# ReleaseCheck backend

NestJS GraphQL API using Apollo and Nest's code first schema generation, with PostgreSQL for local development.

## Run locally with Docker

From this directory:

```sh
cp .env.example .env
docker compose up --build
```

The API is available at <http://localhost:4000/graphql>. PostgreSQL is available on port `5432` with the credentials in `.env.example`. Compose gives the API a `DATABASE_URL` pointing to `db:5432` inside its network. On startup, the API applies any unapplied SQL files recorded by its migration runner. The `releases` table migration runs once and subsequent restarts retain data in the `postgres_data` volume.

The Apollo landing page is available in development. Try this query:

```graphql
query {
  health
}
```

It returns `"ok"`. Source files are bind mounted, so Nest watch mode reloads the service after code changes.

To stop the services, press `Ctrl+C` and run `docker compose down`. PostgreSQL data is stored in the `postgres_data` volume and remains after the containers stop. To remove the database data too, run `docker compose down -v`. If dependencies in `package.json` change, run `docker compose exec api npm install` while the service is up.

## Verify

Run the backend typecheck, build, and tests from this directory:

```sh
npm run typecheck
npm run build
npm test
```

`npm test` builds the backend and runs the Node.js built-in test runner. It uses in-memory database stubs and does not require a running PostgreSQL service or additional test packages.

## Run with Node.js

Requires Node.js 22.18 or newer.

```sh
npm install
npm run start:dev
```

The default port is `4000`. Set `PORT` to change the local and container port. Set `CORS_ORIGIN` to a comma-separated list of allowed browser origins; it defaults to `http://localhost:3000`. Set `DATABASE_URL` to a PostgreSQL connection string before starting the API, for example `postgresql://releasecheck:releasecheck_dev@localhost:5432/releasecheck` when using the Compose database from the host. Compose configures its own connection string for the API container.

The migration seeds the `states` and `statuses` lookup tables. To re-run those inserts manually against an initialized database, use `psql "$DATABASE_URL" -f scripts/seed-lookups.sql`; the script is safe to run more than once.

## Backend decisions

These decisions define the ReleaseCheck API implementation.

- **GraphQL compatibility:** Keep the Hasura-shaped field names used by `release-check-fe`: `releases`, `releases_by_pk`, `insert_releases_one`, and `update_releases_by_pk`. Support the `uuid`, `jsonb`, and `timestamptz` scalars and the `states_enum` (`active`, `inactive`) and `statuses_enum` (`planned`, `ongoing`, `done`) enums. The list query supports the optional `where.state._eq` filter.
- **Persistence:** Use PostgreSQL as the source of truth, accessed through the `pg` connection pool and `DATABASE_URL`. Store checklist values as JSONB. Store state and status as text with foreign keys to the seeded `states` and `statuses` lookup tables. The versioned SQL migration also installs the `updated_at` trigger. Startup applies unapplied migrations transactionally and records them in `schema_migrations`. No ORM or frontend GraphQL client package is needed.
- **Release behavior:** Keep `active` and `inactive` records in the database; deactivation is a soft delete. The API validates the seven checklist booleans and enforces the status derived from them; updates that change checks derive status when omitted and reject a mismatched status. Non-null database fields reject explicit `null`, and release names must contain non-whitespace text. Updates refresh `updated_at`; a lookup or update for an unknown ID returns `null`.
- **Insert defaults:** `id`, `release_name`, and `status` are required in the GraphQL insert input. `date` may be omitted and then uses the database `NOW()` default; the frontend sends a date because its form requires one. Omitted `checks` become seven unchecked values and require `status: planned`.
- **Frontend boundary:** Leave the frontend unchanged while building the backend. The API exposes the existing GraphQL contract so the frontend can be connected later through configuration; GraphQL requests continue to use native `fetch` on the frontend.

## GraphQL examples

List active releases:

```graphql
query ActiveReleases {
  releases(where: { state: { _eq: active } }) {
    id
    release_name
    date
    state
    status
    checks
  }
}
```

Insert a release (send `checks` as a JSON object variable):

```graphql
mutation InsertRelease(
  $id: uuid!
  $name: String!
  $date: timestamptz!
  $checks: jsonb!
) {
  insert_releases_one(
    object: {
      id: $id
      release_name: $name
      date: $date
      checks: $checks
      state: active
      status: planned
    }
  ) {
    id
    release_name
    status
  }
}
```

Fetch by UUID with `releases_by_pk(id: $id)`. To edit fields or soft delete/reactivate a record, call `update_releases_by_pk(pk_columns: { id: $id }, _set: { ... })`; set `state` to `inactive` or `active`. An unknown UUID returns `null` from both primary-key fields.

## Project layout

- `src/app.module.ts` configures the Apollo GraphQL driver and generated schema.
- `src/database/database.service.ts` owns the PostgreSQL pool and applies versioned migrations at startup.
- `src/releases/release.resolver.ts` implements the release list, lookup, insert, and update operations.
- `migrations/001_create_releases.sql` creates release storage, the state/status lookup tables, and the `updated_at` trigger.
- `scripts/seed-lookups.sql` inserts the supported state and status values idempotently.
- `src/health/health.resolver.ts` provides the starter `health` query.
- `Dockerfile` includes development and production stages.
- `docker-compose.yaml` starts the API in watch mode and PostgreSQL 18 with persistent storage.
