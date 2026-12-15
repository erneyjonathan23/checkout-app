import { HttpPaymentGateway, integritySignature } from './http-payment-gateway';

const CONFIG = {
  baseUrl: 'https://sandbox.example.com/v1',
  publicKey: 'pub_test',
  privateKey: 'prv_test',
  integritySecret: 'integrity_test',
  timeoutMs: 1000,
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const setup = (answer: () => Promise<Response>) => {
  const http = jest.fn<Promise<Response>, Parameters<typeof fetch>>(answer);
  return { http, gateway: new HttpPaymentGateway(CONFIG, http) };
};

const REQUEST = {
  reference: 'ref-1',
  amountInCents: 3100000,
  currency: 'COP' as const,
  customerEmail: 'ana@example.com',
  customerFullName: 'Ana Pérez',
  customerPhoneNumber: '3001234567',
  cardToken: 'tok_test',
  installments: 2,
  acceptanceToken: 'acc',
  personalDataAuthToken: 'pda',
};

describe('integritySignature', () => {
  it('is the SHA-256 of reference, amount, currency and secret', () => {
    // printf '%s' 'ref-13100000COPintegrity_test' | shasum -a 256
    expect(integritySignature('ref-1', 3100000, 'COP', 'integrity_test')).toBe(
      'f1c68e5d6b7a71e17e292f92ca46c485131f55f84096650c0df4b403c7b01fc8',
    );
  });
});

describe('HttpPaymentGateway', () => {
  it('reads both acceptance tokens of the merchant', async () => {
    const { http, gateway } = setup(() =>
      Promise.resolve(
        jsonResponse(200, {
          data: {
            presigned_acceptance: {
              acceptance_token: 'acc',
              permalink: 'https://terms',
            },
            presigned_personal_data_auth: {
              acceptance_token: 'pda',
              permalink: 'https://data',
            },
          },
        }),
      ),
    );

    await expect(gateway.getAcceptanceTokens()).resolves.toEqual({
      ok: true,
      value: {
        acceptanceToken: 'acc',
        termsUrl: 'https://terms',
        personalDataAuthToken: 'pda',
        personalDataAuthUrl: 'https://data',
      },
    });
    expect(http.mock.calls[0][0]).toBe(
      'https://sandbox.example.com/v1/merchants/pub_test',
    );
  });

  it('creates a card payment with the signature and the private key', async () => {
    const { http, gateway } = setup(() =>
      Promise.resolve(
        jsonResponse(201, { data: { id: 'gw-1', status: 'PENDING' } }),
      ),
    );

    await expect(gateway.createCardPayment(REQUEST)).resolves.toEqual({
      ok: true,
      value: { id: 'gw-1', status: 'PENDING' },
    });

    const [url, init] = http.mock.calls[0];
    expect(url).toBe('https://sandbox.example.com/v1/transactions');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer prv_test' });
    expect(JSON.parse(init?.body as string)).toEqual({
      acceptance_token: 'acc',
      accept_personal_auth: 'pda',
      amount_in_cents: 3100000,
      currency: 'COP',
      signature: integritySignature('ref-1', 3100000, 'COP', 'integrity_test'),
      customer_email: 'ana@example.com',
      customer_data: { full_name: 'Ana Pérez', phone_number: '3001234567' },
      reference: 'ref-1',
      payment_method: { type: 'CARD', token: 'tok_test', installments: 2 },
    });
  });

  it('reads a payment and maps unknown statuses to ERROR', async () => {
    const { http, gateway } = setup(() =>
      Promise.resolve(
        jsonResponse(200, { data: { id: 'gw/1', status: 'SOMETHING_NEW' } }),
      ),
    );

    await expect(gateway.getPayment('gw/1')).resolves.toEqual({
      ok: true,
      value: { id: 'gw/1', status: 'ERROR' },
    });
    expect(http.mock.calls[0][0]).toBe(
      'https://sandbox.example.com/v1/transactions/gw%2F1',
    );
  });

  it('turns a non-2xx answer into an error', async () => {
    const { gateway } = setup(() =>
      Promise.resolve(jsonResponse(422, { error: { type: 'INPUT' } })),
    );
    await expect(gateway.createCardPayment(REQUEST)).resolves.toEqual({
      ok: false,
      error: { type: 'PAYMENT_GATEWAY_ERROR', reason: 'HTTP 422' },
    });
    await expect(gateway.getPayment('gw-1')).resolves.toMatchObject({
      ok: false,
    });
    await expect(gateway.getAcceptanceTokens()).resolves.toMatchObject({
      ok: false,
    });
  });

  it('turns network failures and timeouts into an error', async () => {
    const timeout = new DOMException('timed out', 'TimeoutError');
    const { gateway } = setup(() => Promise.reject(timeout));
    await expect(gateway.getPayment('gw-1')).resolves.toEqual({
      ok: false,
      error: { type: 'PAYMENT_GATEWAY_ERROR', reason: 'TimeoutError' },
    });

    const odd = setup(() => Promise.reject('not an error object'));
    await expect(odd.gateway.getPayment('gw-1')).resolves.toEqual({
      ok: false,
      error: { type: 'PAYMENT_GATEWAY_ERROR', reason: 'Unknown error' },
    });
  });
});
