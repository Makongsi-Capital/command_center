import { describe, expect, it } from 'bun:test';
import { t } from 'elysia';
import { createApp } from '../src/app';
import { parseEnv } from '../src/env';
import { createLogger } from '../src/lib/logger';

const env = parseEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
const logger = createLogger(env);

// Extra route so validation handling can be exercised through the real app.
function buildApp() {
  return createApp({ env, logger }).post('/v1/_echo', ({ body }) => body, {
    body: t.Object({ name: t.String({ minLength: 1 }) }),
  });
}

interface HealthBody {
  data: { status: string; service: string };
  meta: { request_id: string; generated_at: string; api_version: string };
}

interface ProblemBody {
  status: number;
  code: string;
  detail: string;
  instance: string;
  request_id: string;
  errors?: Array<{ field: string; code: string; message: string }>;
}

describe('cc-api scaffold', () => {
  it('wraps health responses in the standard envelope', async () => {
    const response = await buildApp().handle(new Request('http://localhost/v1/health'));
    const body = (await response.json()) as HealthBody;

    expect(response.status).toBe(200);
    expect(body.data.status).toBe('ok');
    expect(body.data.service).toBe('cc-api');
    expect(typeof body.meta.request_id).toBe('string');
    expect(body.meta.api_version).toBe('1.0');
    expect(typeof body.meta.generated_at).toBe('string');
    expect(response.headers.get('x-request-id')).toBe(body.meta.request_id);
  });

  it('reuses a caller supplied request id', async () => {
    const response = await buildApp().handle(
      new Request('http://localhost/v1/health', {
        headers: { 'x-request-id': 'cc-web-request-42' },
      }),
    );
    const body = (await response.json()) as HealthBody;

    expect(response.headers.get('x-request-id')).toBe('cc-web-request-42');
    expect(body.meta.request_id).toBe('cc-web-request-42');
  });

  it('returns RFC 9457 problem details for unknown routes', async () => {
    const response = await buildApp().handle(new Request('http://localhost/v1/missing'));
    const body = (await response.json()) as ProblemBody;

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type') ?? '').toContain('application/problem+json');
    expect(body.code).toBe('NOT_FOUND');
    expect(body.instance).toBe('/v1/missing');
    expect(body.request_id).toBe(response.headers.get('x-request-id') ?? '');
  });

  it('returns 503 for data routes when the database is not configured', async () => {
    const response = await buildApp().handle(new Request('http://localhost/v1/units'));
    const body = (await response.json()) as ProblemBody;

    expect(response.status).toBe(503);
    expect(body.code).toBe('UNAVAILABLE');
  });

  it('maps body validation errors to a 422 problem', async () => {
    const response = await buildApp().handle(
      new Request('http://localhost/v1/_echo', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }),
    );
    const body = (await response.json()) as ProblemBody;

    expect(response.status).toBe(422);
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.errors?.some((error) => error.field === 'name')).toBe(true);
  });
});
