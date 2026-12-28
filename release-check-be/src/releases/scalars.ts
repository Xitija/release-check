import { Scalar } from '@nestjs/graphql';
import { Kind, valueFromASTUntyped, type ValueNode } from 'graphql';
import type { CustomScalar } from '@nestjs/graphql';

function asUuid(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new TypeError('uuid must be a valid UUID string.');
  }
  return value;
}

function asTimestamp(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw new TypeError('timestamptz must be a valid date or timestamp string.');
  }
  return date.toISOString();
}

@Scalar('uuid')
export class UuidScalar implements CustomScalar<string, string> {
  description = 'A UUID string.';

  serialize(value: unknown): string {
    return asUuid(value);
  }

  parseValue(value: unknown): string {
    return asUuid(value);
  }

  parseLiteral(ast: ValueNode): string {
    if (ast.kind !== Kind.STRING) {
      throw new TypeError('uuid must be provided as a string.');
    }
    return asUuid(ast.value);
  }
}

@Scalar('timestamptz')
export class TimestampScalar implements CustomScalar<string, string> {
  description = 'An ISO-8601 timestamp with timezone information.';

  serialize(value: unknown): string {
    return asTimestamp(value);
  }

  parseValue(value: unknown): string {
    return asTimestamp(value);
  }

  parseLiteral(ast: ValueNode): string {
    if (ast.kind !== Kind.STRING) {
      throw new TypeError('timestamptz must be provided as a string.');
    }
    return asTimestamp(ast.value);
  }
}

@Scalar('jsonb')
export class JsonbScalar implements CustomScalar<unknown, unknown> {
  description = 'A JSON value stored in PostgreSQL JSONB.';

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
