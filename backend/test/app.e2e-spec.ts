import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PaymentGateway } from './../src/transactions/application/ports/payment-gateway';
import { FakePaymentGateway } from './support/fake-payment-gateway';
import { SEED_PRODUCTS } from './../src/products/infrastructure/persistence/seed-products';

describe('Products API (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PaymentGateway)
      .useValue(new FakePaymentGateway())
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /products lists the seeded products', () =>
    request(app.getHttpServer())
      .get('/products')
      .expect(200)
      .expect(JSON.parse(JSON.stringify(SEED_PRODUCTS))));

  it('GET /products/:id returns one product', () =>
    request(app.getHttpServer())
      .get(`/products/${SEED_PRODUCTS[0].id}`)
      .expect(200)
      .expect(JSON.parse(JSON.stringify(SEED_PRODUCTS[0]))));

  it('GET /products/:id answers 404 for an unknown product', () =>
    request(app.getHttpServer())
      .get('/products/00000000-0000-4000-8000-000000000000')
      .expect(404));

  it('GET /products/:id answers 400 for an invalid id', () =>
    request(app.getHttpServer()).get('/products/not-a-uuid').expect(400));
});
