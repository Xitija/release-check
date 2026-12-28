# ReleaseCheck

ReleaseCheck is a web app for planning and tracking software releases. It provides an active release list, a per-release checklist, and a GraphQL API backed by PostgreSQL. The frontend is a Next.js App Router app; the API is a NestJS GraphQL service that can run locally or be replaced with a Hasura GraphQL endpoint.

## Features

- List active releases and open a release to view or edit it.
- Create releases with a required name and due date, plus optional additional information.
- Track seven release checklist items. Status is calculated from checklist completion: `planned` means no items are complete, `ongoing` means some are complete, and `done` means all are complete.
- Deactivate a release from the list. This is a soft delete: the record remains in the database with `inactive` state and disappears from the active list. A directly opened inactive release can be activated again.
- Select the local API or a remote Hasura endpoint from `/admin` when `ENV=local`. The selection is saved in a browser-specific, persistent, `HttpOnly` cookie.

## Requirements

- Node.js 22.18 or newer
- npm
- Docker Desktop or another Docker Engine with the Compose plugin (for the local API and database)

## Run the full app locally

Start the backend and frontend in separate terminals. Commands below are relative to the repository root.

### 1. Start PostgreSQL and the GraphQL API

```sh
cd release-check-be
cp .env.example .env
docker compose up --build
```

The first start builds the API image, starts PostgreSQL, and applies the database migration. The API is available at <http://localhost:4000/graphql>; PostgreSQL is available on port `5432`. The Compose defaults create a development database with the credentials in `release-check-be/.env.example`. Override those values in `release-check-be/.env` if needed.

Keep this terminal running. Compose persists database files in the `postgres_data` volume, so release records remain after stopping and restarting the containers.

### 2. Configure and start the frontend

In another terminal:

```sh
cd release-check-fe
cp .env.example .env.local
```

Set `ADMIN_SECRET` in `release-check-fe/.env.local` to a password you choose. Keep it private. The provided `ENV=local` setting enables the Server settings link in the header. The local GraphQL URL already defaults to `http://localhost:4000/graphql`.

Start Next.js:

```sh
npm install
npm run dev
```

Open <http://localhost:3000>. Go to **Server settings** in the header (or open <http://localhost:3000/admin>), enter the `ADMIN_SECRET` password, and select **Local**. Then return to the home page. The release list refreshes after the switch.

On the first run, the browser selection defaults to **Remote**. If `RELEASE_GRAPHQL_URL` is blank, the initial release request will show a configuration error until you select **Local**. The switch page remains available so you can make that change.

### Stop the app

Stop the frontend with `Ctrl+C`. Stop the backend from its terminal with `Ctrl+C`, or from `release-check-be` run:

```sh
docker compose down
```

The database volume is retained. To delete the local database and all its records as well, run `docker compose down -v` from `release-check-be`.

## Using ReleaseCheck

### Release list

The home page (`/`) shows active releases with their due dates and calculated statuses. Select a release name or **View** to open its details. **New release** opens the creation form. **Delete** deactivates the release; it does not erase the database record.

### Create a release

1. Select **New release**.
2. Enter a release name and due date. Both fields are required.
3. Optionally enter additional information.
4. Mark any checklist items already completed.
5. Select **Save**.

New releases start in the active state. The initial status is based on the checklist, so a release with no completed items starts as `planned`.

### View and edit a release

Open a release from the list. Change its name, due date, additional information, or checklist items, then select **Save**. The status is recalculated from the checklist and cannot be set directly. The **Delete** action deactivates the release; an inactive release opened directly by its UUID can be activated again.

### Switch between Local and Remote

The `/admin` page asks for `ADMIN_SECRET` each time it is visited or reloaded. After unlocking, select:

- **Local** to send GraphQL requests to `RELEASE_GRAPHQL_LOCAL_URL` (defaults to `http://localhost:4000/graphql`).
- **Remote** to send requests to `RELEASE_GRAPHQL_URL` and include `RELEASE_GRAPHQL_SECRET` as the Hasura admin secret header.

The selection persists in that browser for one year. Each admin request checks the password again; the password is only held in the page's memory and sent to the server for verification. A selected endpoint error is shown in the app; requests do not automatically fall back to the other endpoint.

The header link is shown only when `ENV=local`. This is a build-time frontend setting, so restart the dev server after changing it. The `/admin` route itself still exists if opened directly.

## Configuration

Frontend settings belong in `release-check-fe/.env.local` and are read by the Next.js server unless noted:

| Variable | Purpose | Local setup |
| --- | --- | --- |
| `ENV` | Enables the Server settings link when exactly `local`. Read by Next.js config at build/start time. | `local` |
| `ADMIN_SECRET` | Password required by the admin page and server-mode endpoint. | Choose a private value |
| `RELEASE_GRAPHQL_LOCAL_URL` | GraphQL endpoint used by Local mode. | `http://localhost:4000/graphql` |
| `RELEASE_GRAPHQL_URL` | GraphQL endpoint used by Remote mode. | Leave blank if only using Local mode |
| `RELEASE_GRAPHQL_SECRET` | Secret forwarded to the remote Hasura endpoint only. | Leave blank for the local NestJS API |

Backend settings belong in `release-check-be/.env` and control Docker Compose, PostgreSQL, and the API:

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | API port exposed to the host | `4000` |
| `CORS_ORIGIN` | Allowed browser origin for the API | `http://localhost:3000` |
| `POSTGRES_PORT` | PostgreSQL host port | `5432` |
| `POSTGRES_USER` | PostgreSQL user | `releasecheck` |
| `POSTGRES_PASSWORD` | PostgreSQL password | `releasecheck_dev` |
| `POSTGRES_DB` | Database name | `releasecheck` |

The frontend proxies browser GraphQL calls through `/api/graphql`. It adds the Hasura secret only in Remote mode; the local NestJS API does not use that secret. Do not put secrets in `NEXT_PUBLIC_` variables or commit `.env.local` / `.env` files.

## Run only one service

### Frontend

The frontend can be started on its own, but release operations require a reachable GraphQL endpoint:

```sh
cd release-check-fe
npm install
cp .env.example .env.local
# Edit .env.local with the endpoint and admin password you will use.
npm run dev
```

### Backend without Docker

Run PostgreSQL separately, export a host-reachable `DATABASE_URL`, then start NestJS:

```sh
cd release-check-be
npm install
export DATABASE_URL='postgresql://releasecheck:your-password@localhost:5432/releasecheck'
npm run start:dev
```

The API listens on port `4000` by default and runs unapplied SQL migrations at startup. The example connection string assumes PostgreSQL is reachable on localhost; replace the username, password, and database with your own values. The NestJS process reads environment variables from its shell, so exporting `DATABASE_URL` is required when running outside Docker.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Active release list |
| `/releases/new` | Create a release |
| `/releases/[id]` | View and edit a release by UUID |
| `/admin` | Password-gated Local/Remote server selector |
| `/api/graphql` | Same-origin GraphQL proxy used by the browser |
| `/api/admin/server-mode` | Password-checked endpoint for reading or changing the browser's server selection |
| `http://localhost:4000/graphql` | Local NestJS GraphQL API |

## Troubleshooting

- **“Admin access is not configured on this server.”** Set `ADMIN_SECRET` in `release-check-fe/.env.local` (or the deployment's server environment) and restart Next.js.
- **“The selected GraphQL service is not configured.”** Set the endpoint and, for Remote mode, the Hasura secret. For local development, unlock `/admin` and choose Local.
- **Could not reach the GraphQL service.** Confirm the selected service is running and reachable from the frontend server. `localhost` in `RELEASE_GRAPHQL_LOCAL_URL` refers to the machine/container running Next.js.
- **Server settings link is missing.** Set `ENV=local` in the frontend environment and restart the dev server or rebuild the app.
- **The local API cannot connect to PostgreSQL.** Check that the database container is healthy and that the Compose services are running. When running NestJS outside Docker, use a host-reachable `DATABASE_URL`; inside Compose the service name `db` is used automatically.

## Checks

Run frontend commands from `release-check-fe`:

```sh
npm run lint
npm test
npm run build
```

Run backend commands from `release-check-be`:

```sh
npm run typecheck
npm run build
npm test
```

The frontend tests use Node's built-in test runner and Node.js 22.6 or newer. Backend tests use in-memory database stubs and do not require Docker or PostgreSQL.
