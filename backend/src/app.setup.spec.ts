import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { FakePaymentGateway } from '../test/support/fake-payment-gateway';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { PaymentGateway } from './transactions/application/ports/payment-gateway';

describe('configureApp', () => {
  let app: INestApplication<App>;

  const start = async (env: Record<string, string | undefined>) => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PaymentGateway)
      .useValue(new FakePaymentGateway())
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app, env);
    await app.init();
    return app.getHttpServer();
  };

  afterEach(async () => {
    await app.close();
  });

  it('sends security headers and hides the framework', async () => {
    const res = await request(await start({}))
      .get('/products')
      .expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toContain('max-age=');
    expect(res.headers['content-security-policy']).toContain(
      "default-src 'self'",
    );
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows only the configured frontend origins', async () => {
    const server = await start({
      CORS_ORIGIN: 'https://shop.example.com,http://localhost:5173',
    });
    const allowed = await request(server)
      .get('/products')
      .set('Origin', 'https://shop.example.com');
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://shop.example.com',
    );
    const other = await request(server)
      .get('/products')
      .set('Origin', 'https://evil.example.com');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows the local frontend by default', async () => {
    const res = await request(await start({}))
      .get('/products')
      .set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
  });

  it('publishes the OpenAPI document with every endpoint', async () => {
    const res = await request(await start({}))
      .get('/docs-json')
      .expect(200);
    expect(Object.keys(res.body.paths).sort()).toEqual([
      '/acceptance-tokens',
      '/fees',
      '/products',
      '/products/{id}',
      '/transactions',
      '/transactions/{id}',
      '/webhooks/payments',
    ]);
    const body =
      res.body.paths['/transactions'].post.requestBody.content[
        'application/json'
      ].schema;
    expect(body.required).toContain('payment');
    expect(body.additionalProperties).toBe(false);
  });

  it('serves everything under the API prefix, docs included', async () => {
    const server = await start({ API_PREFIX: 'api' });
    await request(server).get('/api/products').expect(200);
    await request(server).get('/products').expect(404);
    const docs = await request(server).get('/api/docs-json').expect(200);
    expect(Object.keys(docs.body.paths)).toContain('/api/transactions');
  });

  it('sends no CORS headers when the front shares the domain', async () => {
    const res = await request(await start({ CORS_ORIGIN: '' }))
      .get('/products')
      .set('Origin', 'https://shop.example.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('refuses requests that do not come through the CDN', async () => {
    const server = await start({ ORIGIN_VERIFY_SECRET: 's3cret' });
    await request(server).get('/products').expect(403);
    await request(server)
      .get('/products')
      .set('x-origin-verify', 'wrong!')
      .expect(403);
    await request(server)
      .get('/products')
      .set('x-origin-verify', 's3cret')
      .expect(200);
  });

  describe('behind CloudFront', () => {
    const previous = process.env.TRUST_CDN_HEADERS;
    afterEach(() => {
      process.env.TRUST_CDN_HEADERS = previous;
    });

    const pay = (server: App, viewer: string) =>
      request(server)
        .post('/transactions')
        .set('CloudFront-Viewer-Address', viewer)
        .send({});

    it('limits each viewer, not the CDN address all requests share', async () => {
      process.env.TRUST_CDN_HEADERS = 'true';
      const server = await start({});
      for (let i = 0; i < 10; i += 1) {
        await pay(server, '203.0.113.7:1000').expect(400);
      }
      await pay(server, '203.0.113.7:2000').expect(429);
      await pay(server, '198.51.100.2:1000').expect(400);
    });

    it('ignores the header unless the deployment trusts it', async () => {
      delete process.env.TRUST_CDN_HEADERS;
      const server = await start({});
      for (let i = 0; i < 10; i += 1) {
        await pay(server, `203.0.113.${i}:1000`).expect(400);
      }
      await pay(server, '198.51.100.2:1000').expect(429);
    });
  });

  it('limits payment attempts to 10 a minute per client', async () => {
    const server = await start({});
    for (let i = 0; i < 10; i += 1) {
      await request(server).post('/transactions').send({}).expect(400);
    }
    await request(server).post('/transactions').send({}).expect(429);
    // Reading products still works.
    await request(server).get('/products').expect(200);
  });
});
