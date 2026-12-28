import { Query, Resolver } from '@nestjs/graphql';

@Resolver()
export class HealthResolver {
  @Query(() => String, { description: 'Returns the API health status.' })
  health(): string {
    return 'ok';
  }
}
