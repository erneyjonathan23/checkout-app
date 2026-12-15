import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { SEED_PRODUCTS } from '../src/products/infrastructure/persistence/seed-products';
import { PaymentGateway } from '../src/transactions/application/ports/payment-gateway';
import { FakePaymentGateway } from './support/fake-payment-gateway';

const product = SEED_PRODUCTS[1];

const body = (quantity = 1) => ({
  productId: product.id,
  quantity,
  customer: {
    email: 'ana@example.com',
    fullName: 'Ana Pérez',
    phoneNumber: '3001234567',
  },
  delivery: {
    addressLine: 'Calle 10 # 20-30',
    city: 'Medellín',
    region: 'Antioquia',
  },
  payment: {
    cardToken: 'tok_test',
    installments: 1,
    acceptanceToken: 'acc',
    personalDataAuthToken: 'pda',
  },
});

describe('Checkout API (e2e)', () => {
  let app: INestApplication<App>;
  let gateway: FakePaymentGateway;

  beforeEach(async () => {
    gateway = new FakePaymentGateway();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PaymentGateway)
      .useValue(gateway)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /acceptance-tokens returns the terms to accept', () =>
    request(app.getHttpServer())
      .get('/acceptance-tokens')
      .expect(200)
      .expect((res) =>
        expect(res.body.acceptanceToken).toBe('acceptance-token'),
      ));

  it('pays, settles and updates the stock', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/transactions')
      .send(body(2))
      .expect(201);
    expect(created.body).toMatchObject({
      status: 'PENDING',
      amounts: { totalInCents: product.priceInCents * 2 + 300000 + 800000 },
    });

    const read = await request(server)
      .get(`/transactions/${created.body.id}`)
      .expect(200);
    expect(read.body).toMatchObject({
      status: 'APPROVED',
      delivery: { status: 'ASSIGNED' },
    });

    const stock = await request(server).get(`/products/${product.id}`);
    expect(stock.body.stock).toBe(product.stock - 2);
  });

  it('answers 409 when there is not enough stock', () =>
    request(app.getHttpServer())
      .post('/transactions')
      .send(body(product.stock + 1))
      .expect(409));

  it('answers 400 for an invalid body, card data included', async () => {
    const res = await request(app.getHttpServer())
      .post('/transactions')
      .send({ ...body(), cardNumber: '4242424242424242' })
      .expect(400);
    expect(res.body.errors).toEqual([expect.objectContaining({ field: '' })]);
  });

  it('answers 400 for an invalid transaction id', () =>
    request(app.getHttpServer()).get('/transactions/abc').expect(400));
});
