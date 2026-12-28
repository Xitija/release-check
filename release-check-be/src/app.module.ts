import { Module } from '@nestjs/common';
import { ApolloDriver } from '@nestjs/apollo';
import type { ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule } from '@nestjs/graphql';
import { DatabaseService } from './database/database.service';
import { HealthResolver } from './health/health.resolver';
import { ReleaseResolver } from './releases/release.resolver';
import {
  JsonbScalar,
  TimestampScalar,
  UuidScalar,
} from './releases/scalars';

@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      sortSchema: true,
    }),
  ],
  providers: [
    DatabaseService,
    HealthResolver,
    JsonbScalar,
    ReleaseResolver,
    TimestampScalar,
    UuidScalar,
  ],
})
export class AppModule {}
