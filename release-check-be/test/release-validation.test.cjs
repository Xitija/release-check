require("reflect-metadata");

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { isNonNullType, parse, validate } = require("graphql");
const { NestFactory } = require("@nestjs/core");
const {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} = require("@nestjs/graphql");
const { ReleaseResolver } = require("../dist/releases/release.resolver.js");
const {
  JsonbScalar,
  TimestampScalar,
  UuidScalar,
} = require("../dist/releases/scalars.js");

const releaseId = "00000000-0000-0000-0000-000000000001";
const emptyChecks = {
  all_prs_merged: false,
  changelog_updated: false,
  tests_pass: false,
  release_github: false,
  demo_deployed: false,
  demo_tested: false,
  in_prod: false,
};

let schemaBuilder;
let graphqlSchema;

before(async () => {
  schemaBuilder = await NestFactory.createApplicationContext(
    GraphQLSchemaBuilderModule,
    { logger: false },
  );
  graphqlSchema = await schemaBuilder
    .get(GraphQLSchemaFactory)
    .create([ReleaseResolver], [JsonbScalar, TimestampScalar, UuidScalar]);
});

after(async () => {
  await schemaBuilder?.close();
});

function createDatabase({
  insertRows = [],
  selectRows = [],
  updateRows = [],
} = {}) {
  const calls = { queries: [], transactionQueries: [] };
  const database = {
    calls,
    async query(sql, values) {
      calls.queries.push({ sql, values });
      return { rows: insertRows };
    },
    async withTransaction(operation) {
      return operation({
        async query(sql, values) {
          calls.transactionQueries.push({ sql, values });
          return {
            rows: sql.trimStart().startsWith("SELECT")
              ? selectRows
              : updateRows,
          };
        },
      });
    },
  };
  return database;
}

function badUserInput(error) {
  return error?.extensions?.code === "BAD_USER_INPUT";
}

function validInsert(overrides = {}) {
  return {
    id: releaseId,
    release_name: "v1.2.0",
    date: "2026-12-28T00:00:00.000Z",
    checks: emptyChecks,
    status: "planned",
    ...overrides,
  };
}

test("the generated insert input requires status", () => {
  const insertType = graphqlSchema.getType("releases_insert_input");
  assert.ok(insertType);
  assert.ok(isNonNullType(insertType.getFields().status.type));
  assert.equal(isNonNullType(insertType.getFields().date.type), false);

  const errors = validate(
    graphqlSchema,
    parse(`
      mutation MissingStatus($id: uuid!, $date: timestamptz!, $checks: jsonb!) {
        insert_releases_one(object: {
          id: $id
          release_name: "v1.2.0"
          date: $date
          checks: $checks
        }) { id }
      }
    `),
  );
  assert.ok(errors.some((error) => /status/.test(error.message)));

  const compatibleErrors = validate(
    graphqlSchema,
    parse(`
      mutation Insert($id: uuid!, $name: String!, $checks: jsonb, $state: states_enum, $status: statuses_enum!) {
        insert_releases_one(object: {
          id: $id
          release_name: $name
          checks: $checks
          state: $state
          status: $status
        }) { id }
      }
    `),
  );
  assert.deepEqual(compatibleErrors, []);
});

test("list, by-ID, checks-update, and state-update operations match the schema", () => {
  const operations = [
    `query MyQuery {
      releases { date id release_name state status }
    }`,
    `mutation UpdateChecks($id: uuid!, $checks: jsonb!) {
      update_releases_by_pk(pk_columns: { id: $id }, _set: { checks: $checks }) {
        id checks
      }
    }`,
    `mutation UpdateState($id: uuid!, $state: states_enum!) {
      update_releases_by_pk(pk_columns: { id: $id }, _set: { state: $state }) {
        updated_at
      }
    }`,
    `query ReleaseById($id: uuid!) {
      releases_by_pk(id: $id) {
        additional_info checks created_at date id release_name state status updated_at
      }
    }`,
  ];

  for (const operation of operations) {
    assert.deepEqual(validate(graphqlSchema, parse(operation)), [], operation);
  }
});

test("insert stores a complete checklist and requires its derived status", async () => {
  const checks = { ...emptyChecks, tests_pass: true };
  const database = createDatabase({ insertRows: [{ id: releaseId }] });
  const resolver = new ReleaseResolver(database);

  await resolver.insertRelease(validInsert({ checks, status: "ongoing" }));

  assert.match(database.calls.queries[0].sql, /INSERT INTO public\.releases/);
  assert.deepEqual(database.calls.queries[0].values[2], checks);
  assert.equal(database.calls.queries[0].values[3], "ongoing");
  assert.equal(database.calls.queries[0].values[4], validInsert().date);

  const mismatchDatabase = createDatabase();
  const mismatchResolver = new ReleaseResolver(mismatchDatabase);
  await assert.rejects(
    mismatchResolver.insertRelease(validInsert({ status: "done" })),
    badUserInput,
  );
  assert.equal(mismatchDatabase.calls.queries.length, 0);
});

test("release list applies the optional state filter", async () => {
  const rows = [{ id: releaseId, state: "active" }];
  const database = createDatabase({ insertRows: rows });
  const resolver = new ReleaseResolver(database);

  assert.deepEqual(await resolver.releases({ state: { _eq: "active" } }), rows);
  assert.deepEqual(await resolver.releases(), rows);
  assert.equal(database.calls.queries[0].values[0], "active");
  assert.match(database.calls.queries[0].sql, /WHERE state = \$1/);
  assert.doesNotMatch(database.calls.queries[1].sql, /WHERE state/);
});

test("primary-key lookup and update return null for missing IDs", async () => {
  const database = createDatabase();
  const resolver = new ReleaseResolver(database);

  assert.equal(await resolver.releaseByPrimaryKey(releaseId), null);
  assert.equal(
    await resolver.updateReleaseByPrimaryKey(
      { id: releaseId },
      { state: "inactive" },
    ),
    null,
  );
  assert.match(
    database.calls.transactionQueries[0].sql,
    /updated_at = NOW\(\)/,
  );
  assert.match(database.calls.transactionQueries[0].sql, /state = \$1/);
  assert.deepEqual(database.calls.transactionQueries[0].values, [
    "inactive",
    releaseId,
  ]);
});

test("updates allow nullable additional information", async () => {
  const database = createDatabase({ updateRows: [{ id: releaseId }] });
  const resolver = new ReleaseResolver(database);

  const result = await resolver.updateReleaseByPrimaryKey(
    { id: releaseId },
    { additional_info: null },
  );

  assert.equal(result.id, releaseId);
  assert.deepEqual(database.calls.transactionQueries[0].values, [
    null,
    releaseId,
  ]);
});

test("omitted insert checks use the unchecked default and explicit nulls are rejected", async () => {
  const database = createDatabase({ insertRows: [{ id: releaseId }] });
  const resolver = new ReleaseResolver(database);
  const { checks: _checks, ...withoutChecks } = validInsert();

  await resolver.insertRelease(withoutChecks);
  assert.deepEqual(database.calls.queries[0].values[2], emptyChecks);
  assert.equal(database.calls.queries[0].values[3], "planned");

  for (const field of ["checks", "date", "state", "status"]) {
    const nullDatabase = createDatabase();
    const nullResolver = new ReleaseResolver(nullDatabase);
    await assert.rejects(
      nullResolver.insertRelease(validInsert({ [field]: null })),
      badUserInput,
      `object.${field} should reject explicit null`,
    );
    assert.equal(nullDatabase.calls.queries.length, 0);
  }
});

test("insert can omit date and uses the database default", async () => {
  const database = createDatabase({ insertRows: [{ id: releaseId }] });
  const resolver = new ReleaseResolver(database);
  const { date: _date, ...withoutDate } = validInsert();

  await resolver.insertRelease(withoutDate);

  assert.doesNotMatch(database.calls.queries[0].sql, /\bdate\b/);
  assert.deepEqual(database.calls.queries[0].values, [
    releaseId,
    "v1.2.0",
    emptyChecks,
    "planned",
  ]);
});

test("insert rejects malformed checks and blank release names", async () => {
  const malformedChecks = [
    null,
    "not an object",
    [true],
    { ...emptyChecks, tests_pass: "yes" },
    { ...emptyChecks, unexpected: true },
    Object.fromEntries(Object.entries(emptyChecks).slice(1)),
  ];

  for (const checks of malformedChecks) {
    const database = createDatabase();
    const resolver = new ReleaseResolver(database);
    await assert.rejects(
      resolver.insertRelease(validInsert({ checks })),
      badUserInput,
    );
    assert.equal(database.calls.queries.length, 0);
  }

  for (const release_name of ["", "   \t  "]) {
    const database = createDatabase();
    const resolver = new ReleaseResolver(database);
    await assert.rejects(
      resolver.insertRelease(validInsert({ release_name })),
      badUserInput,
    );
    assert.equal(database.calls.queries.length, 0);
  }
});

test("updates derive status when checks change and reject mismatched status", async () => {
  const checks = { ...emptyChecks, changelog_updated: true };
  const database = createDatabase({ updateRows: [{ id: releaseId }] });
  const resolver = new ReleaseResolver(database);

  await resolver.updateReleaseByPrimaryKey({ id: releaseId }, { checks });

  const update = database.calls.transactionQueries[0];
  assert.match(update.sql, /checks = \$1/);
  assert.match(update.sql, /status = \$2/);
  assert.deepEqual(update.values, [checks, "ongoing", releaseId]);

  const mismatchDatabase = createDatabase();
  const mismatchResolver = new ReleaseResolver(mismatchDatabase);
  await assert.rejects(
    mismatchResolver.updateReleaseByPrimaryKey(
      { id: releaseId },
      { checks, status: "done" },
    ),
    badUserInput,
  );
  assert.equal(mismatchDatabase.calls.transactionQueries.length, 0);

  const malformedDatabase = createDatabase();
  const malformedResolver = new ReleaseResolver(malformedDatabase);
  await assert.rejects(
    malformedResolver.updateReleaseByPrimaryKey(
      { id: releaseId },
      { checks: "{'tests_pass': true}" },
    ),
    badUserInput,
  );
  assert.equal(malformedDatabase.calls.transactionQueries.length, 0);
});

test("status-only updates compare against locked current checks", async () => {
  const database = createDatabase({
    selectRows: [{ checks: { ...emptyChecks, tests_pass: true } }],
  });
  const resolver = new ReleaseResolver(database);

  await assert.rejects(
    resolver.updateReleaseByPrimaryKey(
      { id: releaseId },
      { status: "planned" },
    ),
    badUserInput,
  );
  assert.equal(database.calls.transactionQueries.length, 1);
  assert.match(database.calls.transactionQueries[0].sql, /FOR UPDATE/);
});

test("updates reject nulls and blank names for non-null release columns", async () => {
  for (const field of ["release_name", "checks", "date", "state", "status"]) {
    const database = createDatabase();
    const resolver = new ReleaseResolver(database);
    await assert.rejects(
      resolver.updateReleaseByPrimaryKey({ id: releaseId }, { [field]: null }),
      badUserInput,
      `_set.${field} should reject explicit null`,
    );
    assert.equal(database.calls.transactionQueries.length, 0);
  }

  const database = createDatabase();
  const resolver = new ReleaseResolver(database);
  await assert.rejects(
    resolver.updateReleaseByPrimaryKey(
      { id: releaseId },
      { release_name: "  " },
    ),
    badUserInput,
  );
  assert.equal(database.calls.transactionQueries.length, 0);
});

test("timestamptz accepts only valid ISO timestamps with an explicit timezone", () => {
  const scalar = new TimestampScalar();
  assert.equal(
    scalar.parseValue("2026-12-28T15:30:00+05:30"),
    "2026-12-28T10:00:00.000Z",
  );

  for (const value of [
    1_767_000_000_000,
    "2026-12-28",
    "2026-12-28T15:30:00",
    "2026-02-30T15:30:00Z",
    "2026-12-28T25:30:00Z",
    "2026-12-28T15:30:00+05:75",
  ]) {
    assert.throws(() => scalar.parseValue(value), TypeError);
  }

  assert.equal(
    scalar.serialize(new Date("2026-12-28T10:00:00.000Z")),
    "2026-12-28T10:00:00.000Z",
  );
});
