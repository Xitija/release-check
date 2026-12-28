import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

const MIGRATION_VERSION = "001_create_releases";
const MIGRATION_LOCK_ID = 74838210;

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL must be set before starting the API.");
    }

    this.pool = new Pool({ connectionString });
  }

  async onModuleInit(): Promise<void> {
    await this.pool.query("SELECT 1");
    await this.runMigrations();
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  query<Row extends QueryResultRow = QueryResultRow>(
    sql: string,
    values?: readonly unknown[],
  ) {
    return this.pool.query<Row>(sql, values as unknown[] | undefined);
  }

  async withTransaction<Result>(
    operation: (client: PoolClient) => Promise<Result>,
  ): Promise<Result> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await operation(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  private async runMigrations(): Promise<void> {
    const migrationPath = join(
      process.cwd(),
      "migrations",
      `${MIGRATION_VERSION}.sql`,
    );
    const migrationSql = await readFile(migrationPath, "utf8");
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [
        MIGRATION_LOCK_ID,
      ]);
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
          version TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      const existing = await client.query(
        "SELECT version FROM public.schema_migrations WHERE version = $1",
        [MIGRATION_VERSION],
      );
      if (existing.rowCount === 0) {
        await client.query(migrationSql);
        await client.query(
          "INSERT INTO public.schema_migrations (version) VALUES ($1)",
          [MIGRATION_VERSION],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
