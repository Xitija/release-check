"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { parseChecks, statusFromChecks, type Release, type ReleaseChecks, type ReleaseState, type ReleaseStatus } from "./data";

type GraphQLResult<T> = { data?: T; errors?: { message: string }[] };
type ReleaseSummary = { id: string; date: string; release_name: string; state: ReleaseState; status: ReleaseStatus; checks: unknown };
type ReleaseRecord = ReleaseSummary & { additional_info: string | null; checks: unknown };
type Store = {
  releases: Release[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  byId: (id: string) => Promise<Release>;
  create: (input: { id: string; release_name: string; additional_info: string; checks: ReleaseChecks }) => Promise<string>;
  update: (release: Release) => Promise<void>;
  setState: (id: string, state: ReleaseState) => Promise<void>;
};

const ReleaseContext = createContext<Store | null>(null);

async function graphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/graphql", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const result = await response.json() as GraphQLResult<T>;
  if (!response.ok || result.errors?.length) {
    throw new Error(result.errors?.map((item) => item.message).join("; ") || `GraphQL request failed (${response.status}).`);
  }
  if (!result.data) throw new Error("GraphQL response did not contain data.");
  return result.data;
}

function fromSummary(record: ReleaseSummary): Release {
  const checks = parseChecks(record.checks);
  return { id: record.id, name: record.release_name, date: record.date, state: record.state, status: statusFromChecks(checks), checks, remarks: "" };
}

function fromRecord(record: ReleaseRecord): Release {
  return { ...fromSummary(record), checks: parseChecks(record.checks), remarks: record.additional_info ?? "" };
}

const listQuery = `query ReleaseList { releases(where: { state: { _eq: active } }) { checks date id release_name state status } }`;
const detailQuery = `query ReleaseById($id: uuid!) { releases_by_pk(id: $id) { additional_info checks created_at date id release_name state status updated_at } }`;
const insertMutation = `mutation InsertRelease($id: uuid!, $additional_info: String, $checks: jsonb!, $state: states_enum!, $release_name: String!, $status: statuses_enum!) { insert_releases_one(object: { additional_info: $additional_info, checks: $checks, id: $id, release_name: $release_name, state: $state, status: $status }) { id release_name status } }`;
const updateMutation = `mutation UpdateRelease($id: uuid!, $additional_info: String, $checks: jsonb!, $release_name: String!, $date: timestamptz!, $status: statuses_enum!) { update_releases_by_pk(pk_columns: { id: $id }, _set: { additional_info: $additional_info, checks: $checks, date: $date, release_name: $release_name, status: $status }) { id } }`;
const stateMutation = `mutation UpdateReleaseState($id: uuid!, $state: states_enum!) { update_releases_by_pk(pk_columns: { id: $id }, _set: { state: $state }) { id updated_at } }`;
const releaseRequests = new Map<string, Promise<Release>>();

function fetchReleaseById(id: string): Promise<Release> {
  const inFlight = releaseRequests.get(id);
  if (inFlight) return inFlight;

  const request = graphql<{ releases_by_pk: ReleaseRecord | null }>(detailQuery, { id }).then((data) => {
    if (!data.releases_by_pk) throw new Error("This release could not be found.");
    return fromRecord(data.releases_by_pk);
  });
  releaseRequests.set(id, request);
  void request.then(
    () => { if (releaseRequests.get(id) === request) releaseRequests.delete(id); },
    () => { if (releaseRequests.get(id) === request) releaseRequests.delete(id); },
  );
  return request;
}

export function ReleaseProvider({ children }: { children: React.ReactNode }) {
  const [releases, setReleases] = useState<Release[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await graphql<{ releases: ReleaseSummary[] }>(listQuery);
      setReleases(data.releases.map(fromSummary));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load releases.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  const byId = useCallback((id: string) => fetchReleaseById(id), []);

  const create = useCallback(async (input: { id: string; release_name: string; additional_info: string; checks: ReleaseChecks }) => {
    const data = await graphql<{ insert_releases_one: { id: string } | null }>(insertMutation, {
      ...input,
      state: "active",
      status: "planned",
    });
    if (!data.insert_releases_one) throw new Error("The release was not created.");
    await refresh();
    return data.insert_releases_one.id;
  }, [refresh]);

  const update = useCallback(async (release: Release) => {
    await graphql<{ update_releases_by_pk: { id: string } | null }>(updateMutation, {
      id: release.id,
      additional_info: release.remarks,
      checks: release.checks,
      release_name: release.name,
      date: new Date(`${release.date}T00:00:00.000Z`).toISOString(),
      status: statusFromChecks(release.checks),
    });
    await refresh();
  }, [refresh]);

  const setState = useCallback(async (id: string, state: ReleaseState) => {
    await graphql<{ update_releases_by_pk: { id: string } | null }>(stateMutation, { id, state });
    await refresh();
  }, [refresh]);

  return <ReleaseContext.Provider value={{ releases, loading, error, refresh, byId, create, update, setState }}>{children}</ReleaseContext.Provider>;
}

export function useReleases() {
  const context = useContext(ReleaseContext);
  if (!context) throw new Error("useReleases must be used inside ReleaseProvider");
  return context;
}
