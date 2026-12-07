export interface FieldError {
  field: string;
  code: string;
  message: string;
}

/** RFC 9457 Problem Details, extended with the Command Center fields. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: string;
  detail: string;
  instance: string;
  request_id: string;
  errors?: FieldError[];
}

const STATUS_TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  410: 'Gone',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

export function problemType(code: string): string {
  return `https://errors.mawgroup.id/${code.toLowerCase().replaceAll('_', '-')}`;
}

export function buildProblem(
  status: number,
  code: string,
  detail: string,
  instance: string,
  requestId: string,
  errors?: FieldError[],
): ProblemDetails {
  const problem: ProblemDetails = {
    type: problemType(code),
    title: STATUS_TITLES[status] ?? 'Error',
    status,
    code,
    detail,
    instance,
    request_id: requestId,
  };

  if (errors && errors.length > 0) problem.errors = errors;
  return problem;
}

/**
 * Thrown by route handlers for expected failures. The global error handler
 * converts it into RFC 9457 `application/problem+json`.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly errors?: FieldError[];

  constructor(status: number, code: string, detail: string, errors?: FieldError[]) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.errors = errors;
  }
}

export function badRequest(detail: string): ApiError {
  return new ApiError(400, 'BAD_REQUEST', detail);
}

export function unauthenticated(detail = 'Sesi tidak valid atau sudah berakhir.'): ApiError {
  return new ApiError(401, 'UNAUTHENTICATED', detail);
}

export function forbidden(detail = 'Tidak memiliki izin untuk aksi ini.'): ApiError {
  return new ApiError(403, 'FORBIDDEN', detail);
}

export function notFound(detail = 'Resource tidak ditemukan.'): ApiError {
  return new ApiError(404, 'NOT_FOUND', detail);
}

export function conflict(detail: string): ApiError {
  return new ApiError(409, 'CONFLICT', detail);
}

export function validationFailed(detail: string, errors: FieldError[]): ApiError {
  return new ApiError(422, 'VALIDATION_ERROR', detail, errors);
}
