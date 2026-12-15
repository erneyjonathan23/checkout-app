/**
 * Railway Oriented Programming: every step returns a Result, and the
 * helpers below keep the happy path on one track and the failure on another.
 */
export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

export interface Err<E> {
  readonly ok: false;
  readonly error: E;
}

export type Result<T, E> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });

export const err = <E>(error: E): Err<E> => ({ ok: false, error });

export const fromNullable = <T, E>(
  value: T | null | undefined,
  onMissing: () => E,
): Result<T, E> => (value == null ? err(onMissing()) : ok(value));

export const map = <T, U, E>(
  result: Result<T, E>,
  fn: (value: T) => U,
): Result<U, E> => (result.ok ? ok(fn(result.value)) : result);

export const mapErr = <T, E, F>(
  result: Result<T, E>,
  fn: (error: E) => F,
): Result<T, F> => (result.ok ? result : err(fn(result.error)));

export const andThen = <T, U, E, F>(
  result: Result<T, E>,
  fn: (value: T) => Result<U, F>,
): Result<U, E | F> => (result.ok ? fn(result.value) : result);

export const andThenAsync = async <T, U, E, F>(
  result: Result<T, E> | Promise<Result<T, E>>,
  fn: (value: T) => Promise<Result<U, F>>,
): Promise<Result<U, E | F>> => {
  const resolved = await result;
  return resolved.ok ? fn(resolved.value) : resolved;
};

export const match = <T, E, R>(
  result: Result<T, E>,
  handlers: { ok: (value: T) => R; err: (error: E) => R },
): R => (result.ok ? handlers.ok(result.value) : handlers.err(result.error));
