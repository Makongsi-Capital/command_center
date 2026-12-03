import { randomUUID } from 'node:crypto';
import type { Handle } from '@sveltejs/kit';
import { getSessionUser } from '$lib/server/session';

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.requestId = event.request.headers.get('x-request-id') ?? randomUUID();
  event.locals.user = await getSessionUser(event);

  const response = await resolve(event);
  response.headers.set('x-request-id', event.locals.requestId);
  return response;
};
