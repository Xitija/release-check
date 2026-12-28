"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Release, ReleaseChecks, ReleaseState } from "./data";
import { createRelease, getReleaseById, listActiveReleases, updateRelease, updateReleaseState } from "./graphql-client";

type Store = {
  releases: Release[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  byId: (id: string) => Promise<Release>;
  create: (input: { id: string; name: string; date: string; additionalInfo: string; checks: ReleaseChecks }) => Promise<string>;
  update: (release: Release) => Promise<void>;
  setState: (id: string, state: ReleaseState) => Promise<void>;
};

const ReleaseContext = createContext<Store | null>(null);

export function ReleaseProvider({ children }: { children: React.ReactNode }) {
  const [releases, setReleases] = useState<Release[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setReleases(await listActiveReleases());
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load releases.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  const byId = useCallback((id: string) => getReleaseById(id), []);

  const create = useCallback(async (input: { id: string; name: string; date: string; additionalInfo: string; checks: ReleaseChecks }) => {
    const id = await createRelease(input);
    await refresh();
    return id;
  }, [refresh]);

  const update = useCallback(async (release: Release) => {
    await updateRelease(release);
    await refresh();
  }, [refresh]);

  const setState = useCallback(async (id: string, state: ReleaseState) => {
    await updateReleaseState(id, state);
    await refresh();
  }, [refresh]);

  return <ReleaseContext.Provider value={{ releases, loading, error, refresh, byId, create, update, setState }}>{children}</ReleaseContext.Provider>;
}

export function useReleases() {
  const context = useContext(ReleaseContext);
  if (!context) throw new Error("useReleases must be used inside ReleaseProvider");
  return context;
}
