/** Replaces fetch with a jest mock that answers the given responses in order. */
export const mockFetch = (
  ...responses: Array<{ status?: number; body?: unknown } | Error>
) => {
  const fn = jest.fn();
  for (const response of responses) {
    if (response instanceof Error) {
      fn.mockRejectedValueOnce(response);
    } else {
      const status = response.status ?? 200;
      fn.mockResolvedValueOnce({
        ok: status >= 200 && status < 300,
        status,
        json: () =>
          response.body === undefined
            ? Promise.reject(new SyntaxError('no body'))
            : Promise.resolve(response.body),
      });
    }
  }
  globalThis.fetch = fn;
  return fn;
};
