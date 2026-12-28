"use client";

import { useState } from "react";
import { useReleases } from "../store";

type ServerMode = "local" | "remote";

export function ServerModePanel() {
  const { refresh, error: releaseError } = useReleases();
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<ServerMode | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestMode(nextMode?: ServerMode) {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/admin/server-mode", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password, ...(nextMode ? { mode: nextMode } : {}) }),
      });
      const result = await response.json() as { mode?: ServerMode; error?: string };
      if (!response.ok || (result.mode !== "local" && result.mode !== "remote")) {
        throw new Error(result.error || "Could not update server settings.");
      }
      setMode(result.mode);
      if (nextMode) await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update server settings.");
    } finally {
      setBusy(false);
    }
  }

  if (mode === null) {
    return <div className="admin-modal-backdrop"><form className="admin-content admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title" onSubmit={(event) => { event.preventDefault(); void requestMode(); }}>
      <h1 id="admin-modal-title">Unlock server settings</h1>
      <p>Enter the admin password to view or change the selected server.</p>
      <label className="field admin-password">Admin password<input autoComplete="current-password" autoFocus type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
      {error && <p className="notice error-notice admin-error" role="alert">{error}</p>}
      <button className="button" type="submit" disabled={busy}>{busy ? "Checking…" : "Continue"}</button>
    </form></div>;
  }

  return <section className="admin-content" aria-labelledby="server-mode-title">
    <h1 id="server-mode-title">Choose a server</h1>
    <p>Release data requests will use the selected GraphQL service.</p>
    <div className="server-mode-options" role="group" aria-label="GraphQL server">
      {(["local", "remote"] as const).map((option) => <button key={option} type="button" className={`server-mode-option${mode === option ? " selected" : ""}`} aria-pressed={mode === option} disabled={busy} onClick={() => void requestMode(option)}>{option === "local" ? "Local" : "Remote"}{mode === option && <span className="selected-label">Selected</span>}</button>)}
    </div>
    {(error || releaseError) && <p className="notice error-notice admin-error" role="alert">{error || releaseError}</p>}
    <p className="admin-security-note">This setting is saved in this browser. You will be asked for the password again the next time you visit.</p>
  </section>;
}
