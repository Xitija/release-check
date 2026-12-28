# ReleaseCheck backend

NestJS GraphQL API using Apollo and Nest's code first schema generation, with PostgreSQL for local development.

## Run locally with Docker

From this directory:

```sh
cp .env.example .env
docker compose up --build
```

The API is available at <http://localhost:4000/graphql>. PostgreSQL is available on port `5432` with the credentials in `.env.example`. The API receives a `DATABASE_URL` pointing to `db:5432` inside the Compose network. The current scaffold does not yet use an ORM or persist data.

The Apollo landing page is available in development. Try this query:

```graphql
query {
  health
}
```

It returns `"ok"`. Source files are bind mounted, so Nest watch mode reloads the service after code changes.

To stop the services, press `Ctrl+C` and run `docker compose down`. PostgreSQL data is stored in the `postgres_data` volume and remains after the containers stop. To remove the database data too, run `docker compose down -v`. If dependencies in `package.json` change, run `docker compose exec api npm install` while the service is up.

## Run with Node.js

Requires Node.js 22.18 or newer.

```sh
npm install
npm run start:dev
```

The default port is `4000`. Set `PORT` to change the local and container port. Set `CORS_ORIGIN` to a comma-separated list of allowed browser origins; it defaults to `http://localhost:3000`.

## Project layout

- `src/app.module.ts` configures the Apollo GraphQL driver and generated schema.
- `src/health/health.resolver.ts` provides the starter `health` query.
- `Dockerfile` includes development and production stages.
- `docker-compose.yaml` starts the API in watch mode and PostgreSQL 18 with persistent storage.
