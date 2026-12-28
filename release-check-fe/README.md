# ReleaseCheck

ReleaseCheck is a responsive release checklist UI backed by a Hasura GraphQL API. It uses the Next.js App Router and native `fetch`; no additional client or GraphQL packages are required.

## Run locally

1. Copy `.env.example` to `.env.local`.
2. Set the server-only GraphQL endpoint and Hasura secret:

   ```env
   RELEASE_GRAPHQL_URL=https://your-graphql-host/v1/graphql
   RELEASE_GRAPHQL_SECRET=your-hasura-admin-secret
   ```

3. Install the dependencies already declared by the project and start Next.js:

   ```sh
   npm install
   npm run dev
   ```

The app runs at <http://localhost:3000>. `.env.local` is ignored by Git. Never put the Hasura secret in a `NEXT_PUBLIC_` variable; the browser calls the same-origin `/api/graphql` route, which adds `x-hasura-admin-secret` on the server.

## Design decisions

### API access and data flow

- The release data source is the configured Hasura GraphQL API. There is no local mock data, session storage, or client-side persistence.
- Browser components use native `fetch` to POST GraphQL operations to `/api/graphql`. The Next.js route handler forwards the request to `RELEASE_GRAPHQL_URL` with the secret header and does not expose the secret to the browser.
- The proxy returns upstream GraphQL responses and reports missing configuration, invalid request JSON, and upstream connection failures as errors for the UI to display.
- The list is queried with `state = active`, so inactive releases are not fetched for the list. A release detail can still be loaded by UUID directly.
- Detail loading is a client-side fetch after the route shell loads. Concurrent requests for the same UUID share one in-flight promise, preventing duplicate detail fetches during React Strict Mode effect replay. Completed requests are not cached, so later visits fetch fresh data.

### Data contract

- `ReleaseState` is the database enum `active | inactive`.
- `ReleaseStatus` is the database enum `done | ongoing | planned`. Status is derived from the seven checklist booleans: no completed checks means `planned`, some completed checks means `ongoing`, and all completed checks means `done`.
- The release `date` field is presented as “Due date” in the list and editor. It is mandatory for creation and editable later; the date-only input is sent to GraphQL as midnight UTC.
- The UI maps `release_name` to the release name and `additional_info` to remarks. `date`, `id`, `state`, and `status` map directly.
- The JSONB `checks` value is represented by a typed interface with these keys: `all_prs_merged`, `changelog_updated`, `tests_pass`, `release_github`, `demo_deployed`, `demo_tested`, and `in_prod`. The editor displays fixed checklist labels mapped to these keys. Users can toggle checks, but cannot add or remove checklist entries.
- `checks` is sent as a JSON object variable. The reader also accepts a JSON-encoded string response and defaults missing or invalid keys to unchecked.

### Create, update, and deactivate behavior

- Creating a release requires a name and due date, generates a UUID in the browser, and accepts optional additional information. The insert sends those values, unchecked checks, `state: active`, and the derived initial `status: planned`.
- The list query fetches checks so the displayed status is derived from those values. The detail view derives status live as checkboxes change.
- Editing an existing release updates `release_name`, `additional_info`, `checks`, `date`, and the derived `status` by primary key. The user cannot choose status directly.
- Delete is a soft delete: it updates `state` to `inactive`. Inactive releases disappear from the active list. The detail editor can reactivate a directly opened inactive release.

### Routes and presentation

- `/` displays the active release list with links to detail pages and a create action.
- `/releases/new` displays the create form.
- `/releases/[id]` loads a release by UUID and displays its editable fields and checklist.
- The layout follows the supplied ReleaseCheck reference, with a responsive list table and form. Dates display in English using UTC; the edit form uses the API date’s `YYYY-MM-DD` portion.
- Loading and API errors are shown in the relevant view, with a retry action for the list.

## Checks

```sh
npm run lint
npm test
npm run build
```

The tests use Node's built-in test runner and TypeScript type stripping, so use Node 22.6 or newer when running `npm test`. No test packages are added. They cover status derivation, active list filtering, detail request deduplication, create/update/state mutation variables, and responsive table CSS.
