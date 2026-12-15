export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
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
    throw new ApiError(response.status, message, error.code);
  }
  return body as T;
};
