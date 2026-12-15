import { mockFetch } from '../../test/fetch';
import { ApiError, requestJson } from './http';

describe('requestJson', () => {
  it('sends JSON and returns the parsed body', async () => {
    const fetch = mockFetch({ body: { ok: 1 } });
    await expect(
      requestJson('http://x/a', { method: 'POST', headers: { A: 'b' } }),
    ).resolves.toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledWith('http://x/a', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', A: 'b' },
    });
  });

  it('uses the API message, code and status on errors', async () => {
    mockFetch({ status: 409, body: { message: 'Not enough stock', code: 'OUT_OF_STOCK' } });
    const error = await requestJson('http://x').catch((e: ApiError) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      message: 'Not enough stock',
      code: 'OUT_OF_STOCK',
    });
  });

  it('joins a list of messages and falls back to the status', async () => {
    mockFetch(
      { status: 400, body: { message: ['a', 'b'] } },
      { status: 502 },
    );
    await expect(requestJson('http://x')).rejects.toThrow('a, b');
    await expect(requestJson('http://x')).rejects.toThrow('Error 502');
  });

  it('explains a network failure', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    await expect(requestJson('http://x')).rejects.toMatchObject({
      status: 0,
      message: 'No pudimos conectarnos. Revisa tu internet.',
    });
  });
});
