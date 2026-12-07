export const API_VERSION = '1.0';

export interface ResponseMeta {
  request_id: string;
  generated_at: string;
  api_version: string;
  has_more?: boolean;
  next_cursor?: string | null;
}

export interface Envelope<T> {
  data: T;
  meta: ResponseMeta;
}

export interface EnvelopeOptions {
  has_more?: boolean;
  next_cursor?: string | null;
}

/**
 * Wraps every successful payload in the Command Center response envelope.
 * List endpoints pass `has_more`/`next_cursor`.
 */
export function envelope<T>(
  data: T,
  requestId: string,
  options: EnvelopeOptions = {},
): Envelope<T> {
  const meta: ResponseMeta = {
    request_id: requestId,
    generated_at: new Date().toISOString(),
    api_version: API_VERSION,
  };

  if (options.has_more !== undefined) meta.has_more = options.has_more;
  if (options.next_cursor !== undefined) meta.next_cursor = options.next_cursor;

  return { data, meta };
}
