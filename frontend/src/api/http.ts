export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  /** Parsed error body, to read field details. Never shown as is. */
  readonly body?: unknown;

  constructor(status: number, message: string, code?: string, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

interface ErrorBody {
  message?: string | string[];
  code?: string;
}

/** fetch + JSON, turning non-2xx answers and network failures into ApiError. */
export const requestJson = async <T>(
  url: string,
  init: RequestInit = {},
): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    });
  } catch {
    throw new ApiError(0, 'No pudimos conectarnos. Revisa tu internet.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (body ?? {}) as ErrorBody;
    const message = Array.isArray(error.message)
      ? error.message.join(', ')
      : (error.message ?? `Error ${response.status}`);
    throw new ApiError(response.status, message, error.code, body);
  }
  return body as T;
};
