import { Elysia } from 'elysia';
import type { AppLogger } from '../lib/logger';
import { activityRoutes } from './activity';
import { groupRoutes } from './group';
import { healthRoutes } from './health';
import { peopleRoutes } from './people';
import { unitRoutes } from './units';
import { workRoutes } from './work';

export function createV1Routes(logger: AppLogger) {
  return new Elysia({ name: 'v1', prefix: '/v1' })
    .use(healthRoutes)
    .use(unitRoutes(logger))
    .use(groupRoutes)
    .use(workRoutes)
    .use(peopleRoutes)
    .use(activityRoutes);
}
