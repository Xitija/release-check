"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { checkFields, dateInputValue, emptyChecks, formatDate, statusFromChecks, type Release, type ReleaseChecks } from "./data";
import { useReleases } from "./store";

function Icon({ name }: { name: "eye" | "trash" | "plus" | "check" }) {
  const paths = {
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
    trash: <><path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"/></>,
    plus: <><path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="10"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function Header() {
  const pathname = usePathname();
  const onAdminPage = pathname === "/admin";
  const isLocalEnvironment = process.env.NEXT_PUBLIC_APP_ENV === "local";
  return <header className="brand"><Link href="/" className="brand-title">ReleaseCheck</Link><p>Your all-in-one release checklist tool</p>{isLocalEnvironment && <Link href={onAdminPage ? "/" : "/admin"} className="admin-link">{onAdminPage ? "Home" : "Server settings"}</Link>}</header>;
}

export function ReleaseList() {
  const { releases, loading, error, setState, refresh } = useReleases();
  const [actionError, setActionError] = useState("");
  async function deactivate(id: string) {
    setActionError("");
    try { await setState(id, "inactive"); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : "Could not deactivate release."); }
  }
  return <><Header /><main className="panel list-panel"><div className="panel-toolbar"><span className="toolbar-current">All releases</span><Link className="button" href="/releases/new">New release <Icon name="plus" /></Link></div>{error && <div className="notice error-notice" role="alert">{error}<button className="text-button" onClick={() => void refresh()}>Retry</button></div>}{actionError && <div className="notice error-notice" role="alert">{actionError}</div>}<div className="table-wrap"><table><thead><tr><th>Release</th><th>Due date</th><th>Status</th><th aria-label="View" /><th aria-label="Delete" /></tr></thead><tbody>{releases.map((release) => <tr key={release.id}><td><Link className="release-name" href={`/releases/${release.id}`}>{release.name}</Link></td><td>{formatDate(release.date)}</td><td><span className={`status status-${release.status}`}>{release.status}</span></td><td><Link className="row-action" href={`/releases/${release.id}`}>View <Icon name="eye" /></Link></td><td><button className="row-action" onClick={() => void deactivate(release.id)}>Delete <Icon name="trash" /></button></td></tr>)}</tbody></table>{loading && <p className="empty-state">Loading releases…</p>}{!loading && !error && releases.length === 0 && <p className="empty-state">No active releases. Create one to get started.</p>}</div></main><footer className="footnote">A clear path from planned to shipped.</footer></>;
}

function ReleaseEditorForm({ initial }: { initial: Release | null }) {
  const { create, update, setState } = useReleases();
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [date, setDate] = useState(dateInputValue(initial?.date ?? ""));
  const [remarks, setRemarks] = useState(initial?.remarks ?? "");
  const [checks, setChecks] = useState<ReleaseChecks>(initial?.checks ?? emptyChecks());
  const [currentState, setCurrentState] = useState(initial?.state ?? "active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Release name is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (initial) {
        await update({ ...initial, name: trimmedName, date, remarks, checks });
        router.refresh();
      } else {
        const id = await create({ id: crypto.randomUUID(), name: trimmedName, date, additionalInfo: remarks, checks });
        router.push(`/releases/${id}`);
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save release.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleState() {
    if (!initial) return;
    setSaving(true);
    setError("");
    const nextState = currentState === "active" ? "inactive" : "active";
    try { await setState(initial.id, nextState); setCurrentState(nextState); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update release state."); }
    finally { setSaving(false); }
  }

  return <><Header /><main className="panel editor-panel"><div className="panel-toolbar"><div className="breadcrumbs"><Link href="/" className="toolbar-current">All releases</Link><span className="crumb-chevron">›</span><span className="breadcrumb-current">{initial ? initial.name : "New release"}</span></div>{initial && <button className="button" type="button" disabled={saving} onClick={() => void toggleState()}>{currentState === "active" ? "Delete" : "Activate"} <Icon name="trash" /></button>}</div><form className="release-form" onSubmit={(event) => void save(event)}><div className="form-top"><label className="field">Release<input required disabled={saving} value={name} onChange={(event) => setName(event.target.value)} placeholder="Version 1.2.0" /></label><label className="field">Due date<input type="date" required disabled={saving} value={date} onChange={(event) => setDate(event.target.value)} /></label></div><div className="detail-meta"><span>Status: <strong>{statusFromChecks(checks)}</strong></span></div><section className="checklist" aria-label="Release checklist"><div className="checklist-heading"><h2>Checklist</h2><span>{Object.values(checks).filter(Boolean).length} of {checkFields.length} complete</span></div>{checkFields.map(({ key, text }) => <div className="task-row" key={key}><label><input type="checkbox" disabled={saving} checked={checks[key]} onChange={(event) => setChecks({ ...checks, [key]: event.target.checked })} /><span>{text}</span></label></div>)}</section><label className="field remarks-field">Additional information<textarea disabled={saving} value={remarks} onChange={(event) => setRemarks(event.target.value)} placeholder="Add optional information for this release" rows={5} /></label>{error && <p className="notice error-notice" role="alert">{error}</p>}<div className="form-actions"><Link className="cancel-link" href="/">Cancel</Link><button className="button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save"} {!saving && <Icon name="check" />}</button></div></form></main><footer className="footnote">Release data is saved to the API.</footer></>;
}

export function ReleaseEditor({ releaseId }: { releaseId?: string }) {
  if (!releaseId) return <ReleaseEditorForm initial={null} />;
  return <ReleaseEditorDetails key={releaseId} releaseId={releaseId} />;
}

function ReleaseEditorDetails({ releaseId }: { releaseId: string }) {
  const { byId } = useReleases();
  const [record, setRecord] = useState<Release | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => byId(releaseId)).then((value) => { if (active) setRecord(value); }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load release."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [byId, releaseId]);

  if (loading) return <><Header /><main className="panel not-found">Loading release…</main></>;
  if (error || !record) return <><Header /><main className="panel not-found"><p>{error || "This release could not be found."}</p><Link href="/">Back to all releases</Link></main></>;
  return <ReleaseEditorForm key={record.id} initial={record} />;
}
