import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";
import { GraphQLError } from "graphql";
import { DatabaseService } from "../database/database.service";
import { UuidScalar } from "./scalars";
import {
  Release,
  ReleaseChecks,
  ReleaseInsertInput,
  ReleasePrimaryKeyInput,
  ReleaseSetInput,
  ReleaseStatus,
  ReleaseWhereInput,
} from "./release.types";

const checkKeys: (keyof ReleaseChecks)[] = [
  "all_prs_merged",
  "changelog_updated",
  "tests_pass",
  "release_github",
  "demo_deployed",
  "demo_tested",
  "in_prod",
];

const updatableFields = [
  "release_name",
  "additional_info",
  "checks",
  "date",
  "state",
  "status",
] as const;

function badInput(message: string): never {
  throw new GraphQLError(message, {
    extensions: { code: "BAD_USER_INPUT" },
  });
}

function invalidStoredChecks(): never {
  throw new GraphQLError("A stored release has an invalid checks value.", {
    extensions: { code: "INTERNAL_SERVER_ERROR" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}

function emptyChecks(): ReleaseChecks {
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

function validateInputChecks(value: unknown, fieldName: string): ReleaseChecks {
  if (!isRecord(value)) {
    return badInput(
      `${fieldName} must be an object with the seven checklist keys.`,
    );
  }

  const keys = Object.keys(value);
  if (
    keys.length !== checkKeys.length ||
    checkKeys.some((key) => !Object.hasOwn(value, key)) ||
    keys.some((key) => !checkKeys.includes(key as keyof ReleaseChecks))
  ) {
    return badInput(
      `${fieldName} must contain exactly the seven checklist keys.`,
    );
  }

  for (const key of checkKeys) {
    if (typeof value[key] !== "boolean") {
      return badInput(`${fieldName}.${key} must be a boolean.`);
    }
  }

  return value as unknown as ReleaseChecks;
}

function normalizeStoredChecks(value: unknown): ReleaseChecks {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return invalidStoredChecks();
    }
  }

  if (!isRecord(parsed)) {
    return invalidStoredChecks();
  }
  if (
    Object.keys(parsed).some(
      (key) => !checkKeys.includes(key as keyof ReleaseChecks),
    )
  ) {
    return invalidStoredChecks();
  }

  const checks = emptyChecks();
  for (const key of checkKeys) {
    if (!Object.hasOwn(parsed, key)) continue;
    if (typeof parsed[key] !== "boolean") {
      return invalidStoredChecks();
    }
    checks[key] = parsed[key];
  }
  return checks;
}

function statusForChecks(checks: ReleaseChecks): ReleaseStatus {
  const completed = checkKeys.filter((key) => checks[key]).length;
  if (completed === 0) return ReleaseStatus.planned;
  if (completed === checkKeys.length) return ReleaseStatus.done;
  return ReleaseStatus.ongoing;
}

function rejectExplicitNulls(
  input: object,
  fields: readonly string[],
  inputName: string,
): void {
  const values = input as Record<string, unknown>;
  for (const field of fields) {
    if (values[field] === null) {
      badInput(`${inputName}.${field} cannot be null.`);
    }
  }
}

function normalizedReleaseName(value: string, fieldName: string): string {
  const name = value.trim();
  if (!name) {
    return badInput(`${fieldName} must not be blank.`);
  }
  return name;
}

@Resolver(() => Release)
export class ReleaseResolver {
  constructor(private readonly database: DatabaseService) {}

  @Query(() => [Release], { name: "releases" })
  async releases(
    @Args("where", { type: () => ReleaseWhereInput, nullable: true })
    where?: ReleaseWhereInput,
  ): Promise<Release[]> {
    if (where?.state?._eq) {
      const result = await this.database.query<Release>(
        "SELECT * FROM public.releases WHERE state = $1 ORDER BY date, id",
        [where.state._eq],
      );
      return result.rows;
    }

    const result = await this.database.query<Release>(
      "SELECT * FROM public.releases ORDER BY date, id",
    );
    return result.rows;
  }

  @Query(() => Release, { name: "releases_by_pk", nullable: true })
  async releaseByPrimaryKey(
    @Args("id", { type: () => UuidScalar }) id: string,
  ): Promise<Release | null> {
    const result = await this.database.query<Release>(
      "SELECT * FROM public.releases WHERE id = $1",
      [id],
    );
    return result.rows[0] ?? null;
  }

  @Mutation(() => Release, { name: "insert_releases_one" })
  async insertRelease(
    @Args("object", { type: () => ReleaseInsertInput })
    object: ReleaseInsertInput,
  ): Promise<Release> {
    rejectExplicitNulls(
      object,
      ["checks", "date", "state", "status"],
      "object",
    );

    const releaseName = normalizedReleaseName(
      object.release_name,
      "object.release_name",
    );
    const checks =
      object.checks === undefined
        ? emptyChecks()
        : validateInputChecks(object.checks, "object.checks");
    const expectedStatus = statusForChecks(checks);
    if (object.status !== expectedStatus) {
      return badInput(
        `object.status must be ${expectedStatus} for the provided checks.`,
      );
    }

    const columns = ["id", "release_name", "checks", "status"];
    const values: unknown[] = [object.id, releaseName, checks, expectedStatus];
    if (object.date !== undefined) {
      columns.push("date");
      values.push(object.date);
    }
    if (object.additional_info !== undefined) {
      columns.push("additional_info");
      values.push(object.additional_info);
    }
    if (object.state !== undefined) {
      columns.push("state");
      values.push(object.state);
    }

    const placeholders = values.map((_, index) => `$${index + 1}`);
    const result = await this.database.query<Release>(
      `INSERT INTO public.releases (${columns.join(", ")})
       VALUES (${placeholders.join(", ")})
       RETURNING *`,
      values,
    );
    return result.rows[0];
  }

  @Mutation(() => Release, { name: "update_releases_by_pk", nullable: true })
  async updateReleaseByPrimaryKey(
    @Args("pk_columns", { type: () => ReleasePrimaryKeyInput })
    primaryKey: ReleasePrimaryKeyInput,
    @Args("_set", { type: () => ReleaseSetInput }) set: ReleaseSetInput,
  ): Promise<Release | null> {
    rejectExplicitNulls(
      set,
      ["release_name", "checks", "date", "state", "status"],
      "_set",
    );

    const update = { ...set };
    if (update.release_name !== undefined) {
      if (update.release_name === null) {
        return badInput("_set.release_name cannot be null.");
      }
      update.release_name = normalizedReleaseName(
        update.release_name,
        "_set.release_name",
      );
    }

    if (update.checks !== undefined) {
      const checks = validateInputChecks(update.checks, "_set.checks");
      const expectedStatus = statusForChecks(checks);
      if (update.status !== undefined && update.status !== expectedStatus) {
        return badInput(
          `_set.status must be ${expectedStatus} for the provided checks.`,
        );
      }
      update.checks = checks;
      update.status = expectedStatus;
    }

    return this.database.withTransaction(async (client) => {
      if (update.checks === undefined && update.status !== undefined) {
        const current = await client.query(
          "SELECT checks FROM public.releases WHERE id = $1 FOR UPDATE",
          [primaryKey.id],
        );
        if (!current.rows[0]) return null;

        const expectedStatus = statusForChecks(
          normalizeStoredChecks(current.rows[0].checks),
        );
        if (update.status !== expectedStatus) {
          return badInput(
            `_set.status must be ${expectedStatus} for the current checks.`,
          );
        }
      }

      const assignments = ["updated_at = NOW()"];
      const values: unknown[] = [];
      for (const field of updatableFields) {
        if (update[field] !== undefined) {
          values.push(update[field]);
          assignments.push(`${field} = $${values.length}`);
        }
      }

      values.push(primaryKey.id);
      const result = await client.query<Release>(
        `UPDATE public.releases
         SET ${assignments.join(", ")}
         WHERE id = $${values.length}
         RETURNING *`,
        values,
      );
      return result.rows[0] ?? null;
    });
  }
}
