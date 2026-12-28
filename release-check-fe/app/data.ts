export interface ReleaseChecks {
  all_prs_merged: boolean;
  changelog_updated: boolean;
  tests_pass: boolean;
  release_github: boolean;
  demo_deployed: boolean;
  demo_tested: boolean;
  in_prod: boolean;
}

export type ReleaseState = "active" | "inactive";
export type ReleaseStatus = "done" | "ongoing" | "planned";

export interface Release {
  id: string;
  name: string;
  date: string;
  state: ReleaseState;
  status: ReleaseStatus;
  checks: ReleaseChecks;
  remarks: string;
}

export const checkFields: { key: keyof ReleaseChecks; text: string }[] = [
  { key: "all_prs_merged", text: "All relevant GitHub pull requests have been merged" },
  { key: "changelog_updated", text: "CHANGELOG.md files have been updated" },
  { key: "tests_pass", text: "All tests are passing" },
  { key: "release_github", text: "Releases in Github created" },
  { key: "demo_deployed", text: "Deployed in demo" },
  { key: "demo_tested", text: "Tested thoroughly in demo" },
  { key: "in_prod", text: "Deployed in production" },
];

export function emptyChecks(): ReleaseChecks {
  return {
    all_prs_merged: false,
    changelog_updated: false,
    tests_pass: false,
    release_github: false,
    demo_deployed: false,
    demo_tested: false,
    in_prod: false,
  };
}

export function statusFromChecks(checks: ReleaseChecks): ReleaseStatus {
  const completed = Object.values(checks).filter(Boolean).length;
  if (completed === 0) return "planned";
  if (completed === Object.keys(checks).length) return "done";
  return "ongoing";
}

export function parseChecks(value: unknown): ReleaseChecks {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      parsed = {};
    }
  }
  const source = typeof parsed === "object" && parsed !== null ? parsed as Record<string, unknown> : {};
  return Object.fromEntries(checkFields.map(({ key }) => [key, source[key] === true])) as unknown as ReleaseChecks;
}

export function formatDate(date: string) {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(date));
}

export function dateInputValue(date: string) {
  return date ? date.slice(0, 10) : "";
}
