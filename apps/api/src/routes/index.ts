import { Elysia } from 'elysia';
import { healthRoutes } from './health';

export const v1Routes = new Elysia({ name: 'v1', prefix: '/v1' }).use(healthRoutes);
