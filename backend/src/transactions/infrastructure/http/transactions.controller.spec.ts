import { NotFoundException, BadGatewayException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ACCEPTANCE,
  FakePaymentGateway,
} from '../../../../test/support/fake-payment-gateway';
import { AppModule } from '../../../app.module';
import { SEED_PRODUCTS } from '../../../products/infrastructure/persistence/seed-products';
import { PaymentGateway } from '../../application/ports/payment-gateway';
import { TransactionsController } from './transactions.controller';

const body = (productId: string, quantity = 1) => ({
  productId,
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

describe('TransactionsController', () => {
  let controller: TransactionsController;
  let gateway: FakePaymentGateway;

  beforeEach(async () => {
    gateway = new FakePaymentGateway();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PaymentGateway)
      .useValue(gateway)
      .compile();
    controller = moduleRef.get(TransactionsController);
  });

  it('returns the fees the API charges', () => {
    expect(controller.getFees()).toEqual({
      baseFeeInCents: 300000,
      deliveryFeeInCents: 800000,
    });
  });

  it('returns the acceptance tokens or 502', async () => {
    await expect(controller.acceptanceTokens()).resolves.toEqual(ACCEPTANCE);
    gateway.acceptanceFails = true;
    await expect(controller.acceptanceTokens()).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('creates a transaction and then reads its final state', async () => {
    const product = SEED_PRODUCTS[0];
    const created = await controller.create(body(product.id));
    expect(created).toMatchObject({ status: 'PENDING', delivery: null });

    const read = await controller.findOne(created.id);
    expect(read).toMatchObject({
      id: created.id,
      status: 'APPROVED',
      delivery: { status: 'ASSIGNED', city: 'Medellín' },
    });
    expect(read).not.toHaveProperty('customerId');
  });

  it('answers 404 for an unknown product or transaction', async () => {
    await expect(
      controller.create(body('00000000-0000-4000-8000-000000000000')),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      controller.findOne('00000000-0000-4000-8000-000000000000'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
