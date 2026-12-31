export interface ChangeEventRecord {
  id: string;
  updated_at?: string;
  deleted_at?: string;
  [key: string]: unknown;
}

export interface ChangeEvent {
  entity: string;
  action?: string;
  record: ChangeEventRecord;
}

export interface ChangesMeta {
  has_more?: boolean;
  next_cursor?: string | null;
  generated_at?: string;
  [key: string]: unknown;
}

export interface ChangesPage {
  events: ChangeEvent[];
  meta: ChangesMeta;
}

export interface ChangesClient {
  fetchChanges(params: {
    since: string;
    cursor?: string;
    limit: number;
    requestId: string;
  }): Promise<ChangesPage>;
}

export class CursorExpiredError extends Error {
  constructor(detail = 'Cursor perubahan sudah kedaluwarsa.') {
    super(detail);
    this.name = 'CursorExpiredError';
  }
}

export class InvalidPayloadError extends Error {
  constructor(readonly detail: string) {
    super(detail);
    this.name = 'InvalidPayloadError';
  }
}

export class BuRequestError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    detail: string,
  ) {
    super(detail);
    this.name = 'BuRequestError';
  }
}

export interface BuClientOptions {
  baseUrl: string;
  tokenUrl?: string;
  clientId?: string;
  clientSecret?: string;
  scope?: string;
  timeoutMs: number;
  maxRetries: number;
  retryBaseMs: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
}

interface ProblemBody {
  code?: string;
  detail?: string;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
}

const RETRYABLE_STATUS = (status: number): boolean => status === 429 || status >= 500;

function parseRetryAfter(header: string | null, nowMs: number): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 60_000);

  const date = Date.parse(header);
  if (!Number.isNaN(date)) return Math.min(Math.max(date - nowMs, 0), 60_000);
  return null;
}

async function readProblem(response: Response): Promise<ProblemBody> {
  try {
    const body = (await response.json()) as ProblemBody;
    return body ?? {};
  } catch {
    return {};
  }
}

function validateChangesPage(body: unknown): ChangesPage {
  if (!body || typeof body !== 'object') {
    throw new InvalidPayloadError('Respons perubahan bukan object.');
  }

  const { data, meta } = body as { data?: unknown; meta?: unknown };
  if (!Array.isArray(data)) {
    throw new InvalidPayloadError('Field data pada change feed bukan array.');
  }
  if (!meta || typeof meta !== 'object') {
    throw new InvalidPayloadError('Field meta pada change feed tidak ditemukan.');
  }

  const events: ChangeEvent[] = data.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new InvalidPayloadError(`Event #${index} bukan object.`);
    }
    const event = item as { entity?: unknown; action?: unknown; record?: unknown };
    if (typeof event.entity !== 'string' || !event.entity) {
      throw new InvalidPayloadError(`Event #${index} tidak memiliki entity.`);
    }
    if (!event.record || typeof event.record !== 'object') {
      throw new InvalidPayloadError(`Event #${index} tidak memiliki record.`);
    }
    const record = event.record as { id?: unknown };
    if (typeof record.id !== 'string' || !record.id) {
      throw new InvalidPayloadError(`Event #${index} tidak memiliki record.id.`);
    }
    return {
      entity: event.entity,
      ...(typeof event.action === 'string' ? { action: event.action } : {}),
      record: event.record as ChangeEventRecord,
    };
  });

  return { events, meta: meta as ChangesMeta };
}

/**
 * Klien L1 Business Unit. Menangani OAuth2 client credentials (bila
 * dikonfigurasi), timeout, retry exponential backoff + jitter, serta pemetaan
 * error standar BU ke exception yang dikenal pipeline sinkronisasi.
 */
export class BuClient implements ChangesClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly random: () => number;
  private tokenCache: { value: string; expiresAt: number } | null = null;

  constructor(private readonly options: BuClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetch ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.now = options.now ?? (() => Date.now());
    this.random = options.random ?? (() => Math.random());
  }

  async fetchChanges(params: {
    since: string;
    cursor?: string;
    limit: number;
    requestId: string;
  }): Promise<ChangesPage> {
    const url = new URL(`${this.baseUrl}/v1/changes`);
    url.searchParams.set('since', params.since);
    url.searchParams.set('limit', String(params.limit));
    if (params.cursor) url.searchParams.set('cursor', params.cursor);

    return this.requestWithRetry(url, params.requestId);
  }

  private async getAccessToken(): Promise<string | null> {
    const { tokenUrl, clientId, clientSecret } = this.options;
    if (!tokenUrl || !clientId || !clientSecret) return null;

    if (this.tokenCache && this.tokenCache.expiresAt > this.now() + 30_000) {
      return this.tokenCache.value;
    }

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
      scope: this.options.scope ?? 'bu.read',
    });

    let response: Response;
    try {
      response = await this.fetchImpl(tokenUrl, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/x-www-form-urlencoded',
        },
        body,
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (error) {
      throw new BuRequestError('TOKEN_NETWORK_ERROR', 0, (error as Error).message);
    }

    if (!response.ok) {
      const problem = await readProblem(response);
      throw new BuRequestError(
        problem.code ?? 'TOKEN_FAILED',
        response.status,
        problem.detail ?? `Token OAuth2 gagal (${response.status})`,
      );
    }

    const payload = (await response.json()) as TokenResponse;
    if (!payload.access_token) {
      throw new InvalidPayloadError('Token OAuth2 tidak berisi access_token.');
    }

    const expiresInSeconds = Number(payload.expires_in ?? 900);
    this.tokenCache = {
      value: payload.access_token,
      expiresAt: this.now() + expiresInSeconds * 1000,
    };
    return payload.access_token;
  }

  private backoffMs(attempt: number): number {
    const base = Math.min(30_000, this.options.retryBaseMs * 2 ** attempt);
    const jitter = Math.floor(this.random() * 250);
    return base + jitter;
  }

  private async requestWithRetry(url: URL, requestId: string): Promise<ChangesPage> {
    let lastError: BuRequestError | null = null;

    for (let attempt = 0; attempt <= this.options.maxRetries; attempt += 1) {
      try {
        const token = await this.getAccessToken();
        const response = await this.fetchImpl(url, {
          headers: {
            accept: 'application/json',
            'x-request-id': requestId,
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
          signal: AbortSignal.timeout(this.options.timeoutMs),
        });

        if (response.status === 200) {
          return validateChangesPage(await response.json());
        }

        if (response.status === 410) {
          const problem = await readProblem(response);
          throw new CursorExpiredError(problem.detail ?? 'Cursor perubahan kedaluwarsa.');
        }

        if (RETRYABLE_STATUS(response.status)) {
          const problem = await readProblem(response);
          lastError = new BuRequestError(
            problem.code ?? `HTTP_${response.status}`,
            response.status,
            problem.detail ?? `Upstream BU mengembalikan ${response.status}.`,
          );
          if (attempt >= this.options.maxRetries) throw lastError;
          const retryAfter = parseRetryAfter(response.headers.get('retry-after'), this.now());
          await this.sleep(retryAfter ?? this.backoffMs(attempt));
          continue;
        }

        const problem = await readProblem(response);
        throw new BuRequestError(
          problem.code ?? `HTTP_${response.status}`,
          response.status,
          problem.detail ?? `Upstream BU mengembalikan ${response.status}.`,
        );
      } catch (error) {
        if (error instanceof CursorExpiredError || error instanceof InvalidPayloadError)
          throw error;

        if (
          error instanceof BuRequestError &&
          !RETRYABLE_STATUS(error.status) &&
          error.status !== 0
        ) {
          throw error;
        }

        lastError =
          error instanceof BuRequestError
            ? error
            : new BuRequestError('BU_UNAVAILABLE', 0, (error as Error).message);

        if (attempt >= this.options.maxRetries) throw lastError;
        await this.sleep(this.backoffMs(attempt));
      }
    }

    throw lastError ?? new BuRequestError('BU_UNAVAILABLE', 0, 'Permintaan perubahan gagal.');
  }
}
