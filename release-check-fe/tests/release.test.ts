import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFile } from "node:fs/promises";
import {
  createRelease,
  getReleaseById,
  listActiveReleases,
  releaseMutations,
  releaseQueries,
  updateRelease,
  updateReleaseState,
} from "../app/graphql-client.ts";
import { emptyChecks, statusFromChecks, type Release } from "../app/data.ts";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

type Call = { url: string; body: { query: string; variables?: Record<string, unknown> } };

function mockGraphQL(data: unknown) {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) as Call["body"] });
    return new Response(JSON.stringify({ data }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

test("status is planned, ongoing, or done from completed checks", () => {
  const none = emptyChecks();
  assert.equal(statusFromChecks(none), "planned");
  const some = { ...none, tests_pass: true };
  assert.equal(statusFromChecks(some), "ongoing");
  const all = Object.fromEntries(Object.keys(none).map((key) => [key, true])) as unknown as typeof none;
  assert.equal(statusFromChecks(all), "done");
});

test("list requests active releases with their checks and derives status", async () => {
  const checks = { ...emptyChecks(), changelog_updated: true };
  const calls = mockGraphQL({ releases: [{ id: "r-1", date: "2026-12-27T08:00:00Z", release_name: "v1", state: "active", status: "planned", checks }] });
  const releases = await listActiveReleases();
  assert.match(calls[0].body.query, /state:\s*\{\s*_eq:\s*active/);
  assert.match(calls[0].body.query, /checks/);
  assert.equal(releases[0].name, "v1");
  assert.equal(releases[0].status, "ongoing");
});

test("detail query is keyed by UUID and concurrent detail requests are deduplicated", async () => {
  let finish!: (response: Response) => void;
  const calls: Call[] = [];
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) as Call["body"] });
    return new Promise<Response>((resolve) => { finish = resolve; });
  }) as typeof fetch;
  const first = getReleaseById("release-uuid");
  const second = getReleaseById("release-uuid");
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body.variables, { id: "release-uuid" });
  finish(new Response(JSON.stringify({ data: { releases_by_pk: { id: "release-uuid", date: "2026-12-27T08:00:00Z", release_name: "v1", state: "active", status: "planned", checks: emptyChecks(), additional_info: "notes" } } }), { status: 200 }));
  const [release] = await Promise.all([first, second]);
  assert.equal(release.remarks, "notes");
  assert.equal(release.status, "planned");
  assert.match(releaseQueries.byId, /releases_by_pk\(id: \$id\)/);
});

test("create sends required name, due date, optional info, checks, and initial state", async () => {
  const calls = mockGraphQL({ insert_releases_one: { id: "release-uuid" } });
  const id = await createRelease({ id: "release-uuid", name: "v2", date: "2026-12-31", additionalInfo: "optional notes", checks: emptyChecks() });
  assert.equal(id, "release-uuid");
  assert.equal(calls[0].body.query, releaseMutations.insert);
  assert.deepEqual(calls[0].body.variables, {
    id: "release-uuid",
    release_name: "v2",
    date: "2026-12-31T00:00:00.000Z",
    additional_info: "optional notes",
    checks: emptyChecks(),
    state: "active",
    status: "planned",
  });
});

test("update saves release fields, checks, and derived status by primary key", async () => {
  const calls = mockGraphQL({ update_releases_by_pk: { id: "release-uuid" } });
  const checks = { ...emptyChecks(), tests_pass: true };
  const release: Release = { id: "release-uuid", name: "v2", date: "2026-12-31", remarks: "updated notes", checks, state: "active", status: "planned" };
  await updateRelease(release);
  assert.equal(calls[0].body.query, releaseMutations.update);
  assert.deepEqual(calls[0].body.variables, {
    id: "release-uuid",
    additional_info: "updated notes",
    checks,
    release_name: "v2",
    date: "2026-12-31T00:00:00.000Z",
    status: "ongoing",
  });
});

test("delete behavior updates state to inactive", async () => {
  const calls = mockGraphQL({ update_releases_by_pk: { id: "release-uuid", updated_at: "2026-12-27T08:00:00Z" } });
  await updateReleaseState("release-uuid", "inactive");
  assert.equal(calls[0].body.query, releaseMutations.state);
  assert.deepEqual(calls[0].body.variables, { id: "release-uuid", state: "inactive" });
});

test("responsive layout keeps the release table scrollable on narrow screens", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.table-wrap\{overflow-x:auto\}/);
  assert.match(css, /@media\(max-width:640px\)/);
});
