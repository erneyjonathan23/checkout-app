import type { Context } from 'aws-lambda';

const ENV = {
  DATABASE: 'memory',
  API_PREFIX: 'api',
  CORS_ORIGIN: '',
  ORIGIN_VERIFY_SECRET: 'from-cloudfront',
  PAYMENT_API_URL: 'https://payments.example.com/v1',
  PAYMENT_PUBLIC_KEY: 'pub_test',
  PAYMENT_PRIVATE_KEY: 'prv_test',
  PAYMENT_INTEGRITY_SECRET: 'integrity_test',
};

/** HTTP API (payload 2.0) event, as API Gateway sends it to the function. */
const httpEvent = (path: string, headers: Record<string, string> = {}) => ({
  version: '2.0',
  routeKey: '$default',
  rawPath: path,
  rawQueryString: '',
  headers: { host: 'api.example.com', ...headers },
  isBase64Encoded: false,
  requestContext: {
    accountId: '123456789012',
    apiId: 'api',
    domainName: 'api.example.com',
    domainPrefix: 'api',
    requestId: 'request-id',
    routeKey: '$default',
    stage: '$default',
    time: '15/Dec/2026:12:00:00 +0000',
    timeEpoch: 1797336000000,
    http: {
      method: 'GET',
      path,
      protocol: 'HTTP/1.1',
      sourceIp: '203.0.113.7',
      userAgent: 'jest',
    },
  },
});

type HttpResult = { statusCode: number; body: string };

describe('lambda handler', () => {
  const saved = { ...process.env };
  let handler: typeof import('./lambda').handler;

  beforeAll(async () => {
    Object.assign(process.env, ENV);
    ({ handler } = await import('./lambda'));
  });

  afterAll(() => {
    process.env = saved;
  });

  const invoke = async (path: string, headers?: Record<string, string>) =>
    (await handler(httpEvent(path, headers), {
      callbackWaitsForEmptyEventLoop: true,
    } as Context)) as HttpResult;

  it('uses the async two-parameter signature Node.js 24 requires', () => {
    expect(handler).toHaveLength(2);
  });

  it('answers API Gateway requests with the Nest app', async () => {
    const res = await invoke('/api/products', {
      'x-origin-verify': 'from-cloudfront',
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toHaveLength(3);
  });

  it('reuses the app between invocations and keeps the CDN check', async () => {
    const res = await invoke('/api/products');
    expect(res.statusCode).toBe(403);
  });
});
