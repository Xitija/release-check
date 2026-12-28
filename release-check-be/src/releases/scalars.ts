import { Scalar } from "@nestjs/graphql";
import { Kind, valueFromASTUntyped, type ValueNode } from "graphql";
import type { CustomScalar } from "@nestjs/graphql";

function asUuid(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new TypeError("uuid must be a valid UUID string.");
  }
  return value;
}

const isoTimestampPattern =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/;

function asTimestamp(value: unknown): string {
  if (typeof value !== "string") {
    throw new TypeError(
      "timestamptz must be an ISO-8601 timestamp string with a timezone.",
    );
  }

  const match = isoTimestampPattern.exec(value);
  if (!match) {
    throw new TypeError(
      "timestamptz must be an ISO-8601 timestamp string with a timezone.",
    );
  }

  const [
    ,
    year,
    month,
    day,
    hour,
    minute,
    second,
    ,
    zone,
    ,
    offsetHour,
    offsetMinute,
  ] = match;
  const datePart = `${year}-${month}-${day}`;
  const date = new Date(value);
  const calendarDate = new Date(`${datePart}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    Number.isNaN(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== datePart ||
    Number(hour) > 23 ||
    Number(minute) > 59 ||
    Number(second) > 59 ||
    (zone !== "Z" && (Number(offsetHour) > 23 || Number(offsetMinute) > 59))
  ) {
    throw new TypeError(
      "timestamptz must be a valid ISO-8601 timestamp with a timezone.",
    );
  }

  return date.toISOString();
}

@Scalar("uuid")
export class UuidScalar implements CustomScalar<string, string> {
  description = "A UUID string.";

  serialize(value: unknown): string {
    return asUuid(value);
  }

  parseValue(value: unknown): string {
    return asUuid(value);
  }

  parseLiteral(ast: ValueNode): string {
    if (ast.kind !== Kind.STRING) {
      throw new TypeError("uuid must be provided as a string.");
    }
    return asUuid(ast.value);
  }
}

@Scalar("timestamptz")
export class TimestampScalar implements CustomScalar<string, string> {
  description = "An ISO-8601 timestamp with timezone information.";

  serialize(value: unknown): string {
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) {
        throw new TypeError("timestamptz resolved to an invalid date.");
      }
      return value.toISOString();
    }
    return asTimestamp(value);
  }

  parseValue(value: unknown): string {
    return asTimestamp(value);
  }

  parseLiteral(ast: ValueNode): string {
    if (ast.kind !== Kind.STRING) {
      throw new TypeError("timestamptz must be provided as a string.");
    }
    return asTimestamp(ast.value);
  }
}

@Scalar("jsonb")
export class JsonbScalar implements CustomScalar<unknown, unknown> {
  description = "A JSON value stored in PostgreSQL JSONB.";

  serialize(value: unknown): unknown {
    return value;
  }

  parseValue(value: unknown): unknown {
    return value;
  }

  parseLiteral(ast: ValueNode): unknown {
    return valueFromASTUntyped(ast);
  }
}
