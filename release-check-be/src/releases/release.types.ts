import {
  Field,
  InputType,
  ObjectType,
  registerEnumType,
} from "@nestjs/graphql";
import { JsonbScalar, TimestampScalar, UuidScalar } from "./scalars";

export enum ReleaseState {
  active = "active",
  inactive = "inactive",
}

export enum ReleaseStatus {
  planned = "planned",
  ongoing = "ongoing",
  done = "done",
}

registerEnumType(ReleaseState, { name: "states_enum" });
registerEnumType(ReleaseStatus, { name: "statuses_enum" });

export interface ReleaseChecks {
  all_prs_merged: boolean;
  changelog_updated: boolean;
  tests_pass: boolean;
  release_github: boolean;
  demo_deployed: boolean;
  demo_tested: boolean;
  in_prod: boolean;
}

@ObjectType("releases")
export class Release {
  @Field(() => UuidScalar)
  id!: string;

  @Field(() => String)
  release_name!: string;

  @Field(() => String, { nullable: true })
  additional_info!: string | null;

  @Field(() => JsonbScalar)
  checks!: ReleaseChecks;

  @Field(() => TimestampScalar)
  date!: string;

  @Field(() => ReleaseState)
  state!: ReleaseState;

  @Field(() => ReleaseStatus)
  status!: ReleaseStatus;

  @Field(() => TimestampScalar, { nullable: true })
  created_at!: string | null;

  @Field(() => TimestampScalar, { nullable: true })
  updated_at!: string | null;
}

@InputType("releases_insert_input")
export class ReleaseInsertInput {
  @Field(() => UuidScalar)
  id!: string;

  @Field(() => String)
  release_name!: string;

  @Field(() => String, { nullable: true })
  additional_info?: string | null;

  @Field(() => JsonbScalar, { nullable: true })
  checks?: ReleaseChecks | null;

  @Field(() => TimestampScalar, { nullable: true })
  date?: string | null;

  @Field(() => ReleaseState, { nullable: true })
  state?: ReleaseState | null;

  @Field(() => ReleaseStatus)
  status!: ReleaseStatus;
}

@InputType("releases_pk_columns_input")
export class ReleasePrimaryKeyInput {
  @Field(() => UuidScalar)
  id!: string;
}

@InputType("releases_set_input")
export class ReleaseSetInput {
  @Field(() => String, { nullable: true })
  release_name?: string | null;

  @Field(() => String, { nullable: true })
  additional_info?: string | null;

  @Field(() => JsonbScalar, { nullable: true })
  checks?: ReleaseChecks | null;

  @Field(() => TimestampScalar, { nullable: true })
  date?: string | null;

  @Field(() => ReleaseState, { nullable: true })
  state?: ReleaseState | null;

  @Field(() => ReleaseStatus, { nullable: true })
  status?: ReleaseStatus | null;
}

@InputType("states_enum_comparison_exp")
export class ReleaseStateComparisonInput {
  @Field(() => ReleaseState, { nullable: true })
  _eq?: ReleaseState | null;
}

@InputType("releases_bool_exp")
export class ReleaseWhereInput {
  @Field(() => ReleaseStateComparisonInput, { nullable: true })
  state?: ReleaseStateComparisonInput | null;
}
