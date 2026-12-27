"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { initialReleases, type Release } from "./data";

type Store = { releases: Release[]; add: (release: Release) => void; update: (release: Release) => void; remove: (id: string) => void };
const ReleaseContext = createContext<Store | null>(null);

export function ReleaseProvider({ children }: { children: React.ReactNode }) {
  const [releases, setReleases] = useState<Release[]>(initialReleases);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = sessionStorage.getItem("releasecheck-data");
        if (saved) setReleases(JSON.parse(saved) as Release[]);
      } catch { /* Keep the in-memory seed if browser storage is unavailable. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  function commit(next: Release[]) {
    setReleases(next);
    try { sessionStorage.setItem("releasecheck-data", JSON.stringify(next)); } catch { /* Session state still works in memory. */ }
  }
  return <ReleaseContext.Provider value={{ releases, add: (release) => commit([...releases, release]), update: (release) => commit(releases.map((item) => item.id === release.id ? release : item)), remove: (id) => commit(releases.filter((item) => item.id !== id)) }}>{children}</ReleaseContext.Provider>;
}

export function useReleases() {
  const context = useContext(ReleaseContext);
  if (!context) throw new Error("useReleases must be used inside ReleaseProvider");
  return context;
}
