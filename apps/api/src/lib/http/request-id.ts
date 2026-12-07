/** Request ids are opaque, but must stay safe to echo back in a header. */
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

const requestIds = new WeakMap<Request, string>();

/**
 * Returns a stable id for the lifetime of a request. An incoming
 * `X-Request-Id` is reused so traces survive the cc-web → cc-api hop.
 */
export function getRequestId(request: Request): string {
  const cached = requestIds.get(request);
  if (cached) return cached;

  const incoming = request.headers.get('x-request-id')?.trim();
  const requestId = incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : crypto.randomUUID();

  requestIds.set(request, requestId);
  return requestId;
}
