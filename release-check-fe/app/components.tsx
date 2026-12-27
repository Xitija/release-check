"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { defaultTasks, formatDate, releaseStatus, type ChecklistItem } from "./data";
import { useReleases } from "./store";

function Icon({ name }: { name: "eye" | "trash" | "plus" | "check" | "back" }) {
  const paths = { eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>, trash: <><path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"/></>, plus: <><path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="10"/></>, check: <path d="m5 12 4 4L19 6"/>, back: <path d="m15 18-6-6 6-6"/> };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function Header() {
  return <header className="brand"><Link href="/" className="brand-title">ReleaseCheck</Link><p>Your all-in-one release checklist tool</p></header>;
}

export function ReleaseList() {
  const { releases, remove } = useReleases();
  return <><Header /><main className="panel list-panel"><div className="panel-toolbar"><span className="toolbar-current">All releases</span><Link className="button" href="/releases/new">New release <Icon name="plus" /></Link></div><div className="table-wrap"><table><thead><tr><th>Release</th><th>Date</th><th>Status</th><th aria-label="View" /><th aria-label="Delete" /></tr></thead><tbody>{releases.map((release) => <tr key={release.id}><td><Link className="release-name" href={`/releases/${release.id}`}>{release.name}</Link></td><td>{formatDate(release.date)}</td><td><span className={`status status-${releaseStatus(release).toLowerCase()}`}>{releaseStatus(release)}</span></td><td><Link className="row-action" href={`/releases/${release.id}`}>View <Icon name="eye" /></Link></td><td><button className="row-action" onClick={() => remove(release.id)}>Delete <Icon name="trash" /></button></td></tr>)}</tbody></table>{releases.length === 0 && <p className="empty-state">No releases yet. Create one to get started.</p>}</div></main><footer className="footnote">A clear path from planned to shipped.</footer></>;
}

export function ReleaseEditor({ releaseId }: { releaseId?: string }) {
  const { releases, add, update, remove } = useReleases();
  const router = useRouter();
  const existing = releases.find((item) => item.id === releaseId);
  const [name, setName] = useState(existing?.name ?? "");
  const [date, setDate] = useState(existing?.date ?? "");
  const [remarks, setRemarks] = useState(existing?.remarks ?? "");
  const [items, setItems] = useState<ChecklistItem[]>(existing?.checklist ?? defaultTasks.map((text, index) => ({ id: `task-${index + 1}`, text, done: false })));
  if (releaseId && !existing) return <><Header /><main className="panel not-found"><p>This release could not be found.</p><Link href="/">Back to all releases</Link></main></>;

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = existing?.id ?? `${Date.now().toString(36)}`;
    const next = { id, name: name.trim(), date, checklist: items, remarks };
    if (existing) update(next); else add(next);
    router.push(`/releases/${id}`);
  }
  function deleteRelease() { if (existing) { remove(existing.id); router.push("/"); } }

  return <><Header /><main className="panel editor-panel"><div className="panel-toolbar"><div className="breadcrumbs"><Link href="/" className="toolbar-current">All releases</Link><span className="crumb-chevron">›</span><span className="breadcrumb-current">{existing ? existing.name : "New release"}</span></div>{existing && <button className="button" onClick={deleteRelease}>Delete <Icon name="trash" /></button>}</div><form className="release-form" onSubmit={save}><div className="form-top"><label className="field">Release<input autoFocus={!existing} required value={name} onChange={(e) => setName(e.target.value)} placeholder="Version 1.2.0" /></label><label className="field">Date<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label></div><section className="checklist" aria-label="Release checklist"><div className="checklist-heading"><h2>Checklist</h2><span>{items.filter((item) => item.done).length} of {items.length} complete</span></div>{items.map((item) => <div className="task-row" key={item.id}><label><input type="checkbox" checked={item.done} onChange={(e) => setItems(items.map((candidate) => candidate.id === item.id ? { ...candidate, done: e.target.checked } : candidate))} /><span>{item.text}</span></label></div>)}</section><label className="field remarks-field">Additional remarks / tasks<textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Please enter any other important notes for the release" rows={5} /></label><div className="form-actions"><Link className="cancel-link" href="/">Cancel</Link><button className="button" type="submit">Save <Icon name="check" /></button></div></form></main><footer className="footnote">Changes are kept for this browser session.</footer></>;
}

