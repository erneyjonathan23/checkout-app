import { mockFetch } from '../../test/fetch';
import { backendApi } from './backend';

describe('backendApi', () => {
  it('calls each endpoint of the API', async () => {
    const fetch = mockFetch(
      { body: [] },
      { body: {} },
      { body: {} },
      { status: 201, body: { id: 't' } },
      { body: { id: 't/1' } },
    );
    await backendApi.getProducts();
    await backendApi.getFees();
    await backendApi.getAcceptanceTokens();
    await backendApi.createTransaction({ productId: 'p' } as never);
    await backendApi.getTransaction('t/1');

    const calls = fetch.mock.calls.map(([url, init]) => [url, init?.method]);
    expect(calls).toEqual([
      ['http://api.test/products', undefined],
      ['http://api.test/fees', undefined],
      ['http://api.test/acceptance-tokens', undefined],
      ['http://api.test/transactions', 'POST'],
      ['http://api.test/transactions/t%2F1', undefined],
    ]);
    expect(JSON.parse(fetch.mock.calls[3][1].body)).toEqual({ productId: 'p' });
  });
});
