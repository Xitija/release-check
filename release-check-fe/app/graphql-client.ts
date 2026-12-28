import { parseChecks, statusFromChecks, type Release, type ReleaseChecks, type ReleaseState, type ReleaseStatus } from "./data.ts";

type GraphQLResult<T> = { data?: T; errors?: { message: string }[] };
type ReleaseSummary = {
  id: string;
  date: string;
  release_name: string;
  state: ReleaseState;
  status: ReleaseStatus;
  // Hasura JSONB can arrive as an object or an encoded string; parseChecks validates it at the API boundary.
  checks: unknown;
};
type ReleaseRecord = ReleaseSummary & { additional_info?: string | null };

export const releaseQueries = {
  list: `query ReleaseList { releases(where: { state: { _eq: active } }) { checks date id release_name state status } }`,
  byId: `query ReleaseById($id: uuid!) { releases_by_pk(id: $id) { additional_info checks created_at date id release_name state status updated_at } }`,
};

export const releaseMutations = {
  insert: `mutation InsertRelease($id: uuid!, $additional_info: String, $checks: jsonb!, $date: timestamptz!, $state: states_enum!, $release_name: String!, $status: statuses_enum!) { insert_releases_one(object: { additional_info: $additional_info, checks: $checks, date: $date, id: $id, release_name: $release_name, state: $state, status: $status }) { id release_name status } }`,
  update: `mutation UpdateRelease($id: uuid!, $additional_info: String, $checks: jsonb!, $release_name: String!, $date: timestamptz!, $status: statuses_enum!) { update_releases_by_pk(pk_columns: { id: $id }, _set: { additional_info: $additional_info, checks: $checks, date: $date, release_name: $release_name, status: $status }) { id } }`,
  state: `mutation UpdateReleaseState($id: uuid!, $state: states_enum!) { update_releases_by_pk(pk_columns: { id: $id }, _set: { state: $state }) { id updated_at } }`,
};

export async function sendGraphQL<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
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

function fromRecord(record: ReleaseRecord): Release {
  const checks = parseChecks(record.checks);
  return {
    id: record.id,
    name: record.release_name,
    date: record.date,
    state: record.state,
    status: statusFromChecks(checks),
    checks,
    remarks: record.additional_info ?? "",
  };
}

export async function listActiveReleases(): Promise<Release[]> {
  const data = await sendGraphQL<{ releases: ReleaseSummary[] }>(releaseQueries.list);
  return data.releases.map(fromRecord);
}

const inFlightReleases = new Map<string, Promise<Release>>();

export function getReleaseById(id: string): Promise<Release> {
  const inFlight = inFlightReleases.get(id);
  if (inFlight) return inFlight;
  const request = sendGraphQL<{ releases_by_pk: ReleaseRecord | null }>(releaseQueries.byId, { id }).then((data) => {
    if (!data.releases_by_pk) throw new Error("This release could not be found.");
    return fromRecord(data.releases_by_pk);
  });
  inFlightReleases.set(id, request);
  void request.then(
    () => { if (inFlightReleases.get(id) === request) inFlightReleases.delete(id); },
    () => { if (inFlightReleases.get(id) === request) inFlightReleases.delete(id); },
  );
  return request;
}

export async function createRelease(input: {
  id: string;
  name: string;
  date: string;
  additionalInfo: string;
  checks: ReleaseChecks;
}): Promise<string> {
  const data = await sendGraphQL<{ insert_releases_one: { id: string } | null }>(releaseMutations.insert, {
    id: input.id,
    release_name: input.name,
    date: new Date(`${input.date}T00:00:00.000Z`).toISOString(),
    additional_info: input.additionalInfo,
    checks: input.checks,
    state: "active",
    status: statusFromChecks(input.checks),
  });
  if (!data.insert_releases_one) throw new Error("The release was not created.");
  return data.insert_releases_one.id;
}

export async function updateRelease(release: Release): Promise<void> {
  const result = await sendGraphQL<{ update_releases_by_pk: { id: string } | null }>(releaseMutations.update, {
    id: release.id,
    additional_info: release.remarks,
    checks: release.checks,
    release_name: release.name,
    date: new Date(`${release.date}T00:00:00.000Z`).toISOString(),
    status: statusFromChecks(release.checks),
  });
  if (!result.update_releases_by_pk) throw new Error("The release could not be updated.");
}

export async function updateReleaseState(id: string, state: ReleaseState): Promise<void> {
  const result = await sendGraphQL<{ update_releases_by_pk: { id: string } | null }>(releaseMutations.state, { id, state });
  if (!result.update_releases_by_pk) throw new Error("The release state could not be updated.");
}
