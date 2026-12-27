export type ChecklistItem = { id: string; text: string; done: boolean };
export type Release = {
  id: string;
  name: string;
  date: string;
  checklist: ChecklistItem[];
  remarks: string;
};

export const defaultTasks = [
  "All relevant GitHub pull requests have been merged",
  "CHANGELOG.md files have been updated",
  "All tests are passing",
  "Releases in Github created",
  "Deployed in demo",
  "Tested thoroughly in demo",
  "Deployed in production",
];

const checklist = (completed: number): ChecklistItem[] =>
  defaultTasks.map((text, index) => ({ id: `task-${index + 1}`, text, done: index < completed }));

export const initialReleases: Release[] = [
  { id: "1.0.1", name: "Version 1.0.1", date: "2022-09-20", checklist: checklist(7), remarks: "" },
  { id: "1.0.2", name: "Version 1.0.2", date: "2022-09-28", checklist: checklist(7), remarks: "" },
  { id: "1.1.0", name: "Version 1.1.0", date: "2022-10-10", checklist: checklist(3), remarks: "" },
  { id: "2-beta", name: "Version 2 (beta)", date: "2022-11-01", checklist: checklist(0), remarks: "" },
];

export function releaseStatus(release: Release) {
  const done = release.checklist.filter((item) => item.done).length;
  if (!done) return "Planned";
  if (done === release.checklist.length) return "Done";
  return "Ongoing";
}

export function formatDate(date: string) {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}
