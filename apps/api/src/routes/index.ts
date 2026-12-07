import { Elysia } from 'elysia';
import { activityRoutes } from './activity';
import { groupRoutes } from './group';
import { healthRoutes } from './health';
import { peopleRoutes } from './people';
import { unitRoutes } from './units';
import { workRoutes } from './work';

export const v1Routes = new Elysia({ name: 'v1', prefix: '/v1' })
  .use(healthRoutes)
  .use(unitRoutes)
  .use(groupRoutes)
  .use(workRoutes)
  .use(peopleRoutes)
  .use(activityRoutes);
