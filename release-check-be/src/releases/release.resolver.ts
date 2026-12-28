import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { DatabaseService } from '../database/database.service';
import { UuidScalar } from './scalars';
import {
  Release,
  ReleaseInsertInput,
  ReleasePrimaryKeyInput,
  ReleaseSetInput,
  ReleaseWhereInput,
} from './release.types';

const insertableFields = [
  'additional_info',
  'checks',
  'state',
  'status',
] as const;
const updatableFields = [
  'release_name',
  'additional_info',
  'checks',
  'date',
  'state',
  'status',
] as const;

@Resolver(() => Release)
export class ReleaseResolver {
  constructor(private readonly database: DatabaseService) {}

  @Query(() => [Release], { name: 'releases' })
  async releases(
    @Args('where', { type: () => ReleaseWhereInput, nullable: true })
    where?: ReleaseWhereInput,
  ): Promise<Release[]> {
    if (where?.state?._eq) {
      const result = await this.database.query<Release>(
        'SELECT * FROM public.releases WHERE state = $1 ORDER BY date, id',
        [where.state._eq],
      );
      return result.rows;
    }

    const result = await this.database.query<Release>(
      'SELECT * FROM public.releases ORDER BY date, id',
    );
    return result.rows;
  }

  @Query(() => Release, { name: 'releases_by_pk', nullable: true })
  async releaseByPrimaryKey(
    @Args('id', { type: () => UuidScalar }) id: string,
  ): Promise<Release | null> {
    const result = await this.database.query<Release>(
      'SELECT * FROM public.releases WHERE id = $1',
      [id],
    );
    return result.rows[0] ?? null;
  }

  @Mutation(() => Release, { name: 'insert_releases_one' })
  async insertRelease(
    @Args('object', { type: () => ReleaseInsertInput })
    object: ReleaseInsertInput,
  ): Promise<Release> {
    const columns = ['id', 'release_name', 'date'];
    const values: unknown[] = [object.id, object.release_name, object.date];
    for (const field of insertableFields) {
      if (object[field] !== undefined) {
        columns.push(field);
        values.push(object[field]);
      }
    }

    const placeholders = values.map((_, index) => `$${index + 1}`);
    const result = await this.database.query<Release>(
      `INSERT INTO public.releases (${columns.join(', ')})
       VALUES (${placeholders.join(', ')})
       RETURNING *`,
      values,
    );
    return result.rows[0];
  }

  @Mutation(() => Release, { name: 'update_releases_by_pk', nullable: true })
  async updateReleaseByPrimaryKey(
    @Args('pk_columns', { type: () => ReleasePrimaryKeyInput })
    primaryKey: ReleasePrimaryKeyInput,
    @Args('_set', { type: () => ReleaseSetInput }) set: ReleaseSetInput,
  ): Promise<Release | null> {
    const assignments = ['updated_at = NOW()'];
    const values: unknown[] = [];

    for (const field of updatableFields) {
      if (set[field] !== undefined) {
        values.push(set[field]);
        assignments.push(`${field} = $${values.length}`);
      }
    }

    values.push(primaryKey.id);
    const result = await this.database.query<Release>(
      `UPDATE public.releases
       SET ${assignments.join(', ')}
       WHERE id = $${values.length}
       RETURNING *`,
      values,
    );
    return result.rows[0] ?? null;
  }
}
