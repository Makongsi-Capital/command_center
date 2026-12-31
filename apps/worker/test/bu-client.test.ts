import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
  BuClient,
  BuRequestError,
  CursorExpiredError,
  InvalidPayloadError,
} from '../src/bu-client';

let server: ReturnType<typeof Bun.serve>;
let baseUrl: string;
let tokenHits = 0;
let lastChangesRequest: { url: URL; authorization: string | null } | null = null;
const observedRequest = (): { url: URL; authorization: string | null } | null => lastChangesRequest;

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch(request) {
      const url = new URL(request.url);

      if (url.pathname === '/oauth2/token') {
        tokenHits += 1;
        return Response.json({ access_token: 'tok-1', expires_in: 900 });
      }

      if (url.pathname === '/v1/changes') {
        lastChangesRequest = { url, authorization: request.headers.get('authorization') };
        return Response.json({
          data: [
            {
              entity: 'project',
              action: 'upsert',
              record: { id: 'p1', updated_at: '2026-12-01T00:00:00.000Z' },
            },
          ],
          meta: { has_more: false, next_cursor: null },
        });
      }

      return new Response(null, { status: 404 });
    },
  });
  baseUrl = `http://127.0.0.1:${server.port}`;
});

afterAll(() => {
  server.stop(true);
});

function stubFetch(responses: Response[]): { fetchImpl: typeof fetch; calls: () => number } {
  let index = 0;
  const fetchImpl = (async () => {
    const next = responses[index];
    index += 1;
    if (!next) throw new Error('no stubbed response left');
    return next;
  }) as unknown as typeof fetch;
  return { fetchImpl, calls: () => index };
}

describe('BuClient', () => {
  it('fetches changes with a cached OAuth2 bearer token', async () => {
    tokenHits = 0;
    lastChangesRequest = null;

    const client = new BuClient({
      baseUrl: `${baseUrl}/`,
      tokenUrl: `${baseUrl}/oauth2/token`,
      clientId: 'cc-client',
      clientSecret: 'secret',
      timeoutMs: 2000,
      maxRetries: 0,
      retryBaseMs: 10,
    });

    const first = await client.fetchChanges({
      since: '2026-12-01T00:00:00.000Z',
      cursor: 'c1',
      limit: 50,
      requestId: 'req-1',
    });

    const observed = observedRequest();
    expect(first.events).toHaveLength(1);
    expect(first.meta.has_more).toBe(false);
    expect(observed?.authorization).toBe('Bearer tok-1');
    expect(observed?.url.searchParams.get('since')).toBe('2026-12-01T00:00:00.000Z');
    expect(observed?.url.searchParams.get('cursor')).toBe('c1');
    expect(observed?.url.searchParams.get('limit')).toBe('50');
    expect(tokenHits).toBe(1);

    await client.fetchChanges({
      since: '2026-12-01T01:00:00.000Z',
      limit: 25,
      requestId: 'req-2',
    });
    expect(tokenHits).toBe(1);
  });

  it('retries retryable upstream statuses with exponential backoff', async () => {
    const { fetchImpl, calls } = stubFetch([
      Response.json({ code: 'UNAVAILABLE', detail: 'down' }, { status: 503 }),
      Response.json({ data: [], meta: { has_more: false } }),
    ]);
    const delays: number[] = [];

    const client = new BuClient({
      baseUrl: 'http://bu.local',
      timeoutMs: 1000,
      maxRetries: 3,
      retryBaseMs: 100,
      fetch: fetchImpl,
      sleep: async (ms) => {
        delays.push(ms);
      },
      random: () => 0,
    });

    const page = await client.fetchChanges({ since: 'x', limit: 10, requestId: 'r' });

    expect(page.events).toEqual([]);
    expect(calls()).toBe(2);
    expect(delays).toEqual([100]);
  });

  it('maps 410 to CursorExpiredError without retrying', async () => {
    const { fetchImpl, calls } = stubFetch([
      Response.json({ code: 'CURSOR_EXPIRED', detail: 'too old' }, { status: 410 }),
    ]);

    const client = new BuClient({
      baseUrl: 'http://bu.local',
      timeoutMs: 1000,
      maxRetries: 3,
      retryBaseMs: 10,
      fetch: fetchImpl,
      sleep: async () => {},
    });

    await expect(
      client.fetchChanges({ since: 'x', limit: 10, requestId: 'r' }),
    ).rejects.toBeInstanceOf(CursorExpiredError);
    expect(calls()).toBe(1);
  });

  it('rejects malformed envelopes with InvalidPayloadError', async () => {
    const { fetchImpl } = stubFetch([Response.json({ data: {}, meta: {} })]);

    const client = new BuClient({
      baseUrl: 'http://bu.local',
      timeoutMs: 1000,
      maxRetries: 0,
      retryBaseMs: 10,
      fetch: fetchImpl,
    });

    await expect(
      client.fetchChanges({ since: 'x', limit: 10, requestId: 'r' }),
    ).rejects.toBeInstanceOf(InvalidPayloadError);
  });

  it('does not retry non-retryable 4xx responses', async () => {
    const { fetchImpl, calls } = stubFetch([
      Response.json({ code: 'FORBIDDEN', detail: 'scope salah' }, { status: 403 }),
    ]);

    const client = new BuClient({
      baseUrl: 'http://bu.local',
      timeoutMs: 1000,
      maxRetries: 3,
      retryBaseMs: 10,
      fetch: fetchImpl,
      sleep: async () => {},
    });

    await expect(
      client.fetchChanges({ since: 'x', limit: 10, requestId: 'r' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
    expect(calls()).toBe(1);
    await expect(
      new BuClient({
        baseUrl: 'http://bu.local',
        timeoutMs: 1000,
        maxRetries: 0,
        retryBaseMs: 10,
        fetch: stubFetch([Response.json({}, { status: 404 })]).fetchImpl,
      }).fetchChanges({ since: 'x', limit: 10, requestId: 'r' }),
    ).rejects.toBeInstanceOf(BuRequestError);
  });
});
