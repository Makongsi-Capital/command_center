import { describe, expect, it } from 'bun:test';
import { createApp } from '../src/app';
import { parseEnv } from '../src/env';
import { createLogger } from '../src/lib/logger';

describe('metrics endpoint', () => {
  it('exposes Prometheus metrics including HTTP request counters', async () => {
    const env = parseEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
    const app = createApp({ env, logger: createLogger(env) });

    await app.handle(new Request('http://localhost/v1/health'));
    const response = await app.handle(new Request('http://localhost/metrics'));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type') ?? '').toContain('text/plain');
    const body = await response.text();
    expect(body).toContain('cc_api_http_requests_total');
    expect(body).toContain('cc_api_http_request_duration_seconds');
    expect(body).toContain('path="/v1/health"');
    expect(body).toContain('status="200"');
  });
});
