import {
  EVENTS_SECRET,
  signedEvent,
} from '../../../test/support/payment-events';
import { InMemoryDeliveryRepository } from '../../deliveries/infrastructure/in-memory-delivery.repository';
import { InMemoryProductRepository } from '../../products/infrastructure/persistence/in-memory-product.repository';
import { SEED_PRODUCTS } from '../../products/infrastructure/persistence/seed-products';
import { Transaction } from '../domain/transaction';
import { SignedPaymentEventVerifier } from '../infrastructure/payment/signed-payment-event.verifier';
import { InMemoryTransactionRepository } from '../infrastructure/persistence/in-memory-transaction.repository';
import { HandlePaymentEvent } from './handle-payment-event.use-case';
import { TransactionSettler } from './transaction-settler';

const product = SEED_PRODUCTS[0];

const pending: Transaction = {
  id: 'tx-1',
  reference: 'tx-1',
  productId: product.id,
  customerId: 'customer-1',
  quantity: 2,
  amounts: {
    productInCents: product.priceInCents * 2,
    baseFeeInCents: 300000,
    deliveryFeeInCents: 800000,
    totalInCents: product.priceInCents * 2 + 1100000,
  },
  currency: 'COP',
  status: 'PENDING',
  gatewayTransactionId: 'gw-1',
  createdAt: '2026-12-15T12:00:00.000Z',
  updatedAt: '2026-12-15T12:00:00.000Z',
};

const event = (
  overrides: Partial<{
    id: string;
    reference: string;
    status: string;
    amount_in_cents: number;
  }> = {},
  type?: string,
) =>
  signedEvent(
    {
      id: 'gw-1',
      reference: 'tx-1',
      status: 'APPROVED',
      amount_in_cents: pending.amounts.totalInCents,
      ...overrides,
    },
    type ? { event: type } : {},
  );

describe('HandlePaymentEvent', () => {
  let transactions: InMemoryTransactionRepository;
  let products: InMemoryProductRepository;
  let deliveries: InMemoryDeliveryRepository;
  let useCase: HandlePaymentEvent;

  beforeEach(async () => {
    transactions = new InMemoryTransactionRepository();
    // Stock as it is after reserving the 2 units of the pending payment.
    products = new InMemoryProductRepository([
      { ...product, stock: product.stock - 2 },
    ]);
    deliveries = new InMemoryDeliveryRepository();
    await transactions.save(pending);
    await deliveries.save({
      id: 'delivery-1',
      transactionId: 'tx-1',
      productId: product.id,
      customerId: 'customer-1',
      recipientName: 'Ana',
      phoneNumber: '3001234567',
      address: {
        addressLine: 'Calle 10',
        city: 'Medellín',
        region: 'Antioquia',
        country: 'CO',
      },
      status: 'PENDING',
    });
    useCase = new HandlePaymentEvent(
      new SignedPaymentEventVerifier(EVENTS_SECRET),
      transactions,
      new TransactionSettler(transactions, products, deliveries),
    );
  });

  const state = async () => ({
    status: (await transactions.findById('tx-1'))?.status,
    delivery: (await deliveries.findByTransactionId('tx-1'))?.status,
    stock: (await products.findById(product.id))?.stock,
  });

  it('approves a payment the customer stopped watching', async () => {
    expect(await useCase.execute(event())).toEqual({
      ok: true,
      value: 'SETTLED',
    });
    expect(await state()).toEqual({
      status: 'APPROVED',
      delivery: 'ASSIGNED',
      stock: product.stock - 2,
    });
  });

  it('gives the stock back when the payment is declined', async () => {
    await useCase.execute(event({ status: 'DECLINED' }));
    expect(await state()).toEqual({
      status: 'DECLINED',
      delivery: 'CANCELLED',
      stock: product.stock,
    });
  });

  it('applies a repeated event only once', async () => {
    await useCase.execute(event({ status: 'DECLINED' }));
    expect(await useCase.execute(event({ status: 'DECLINED' }))).toEqual({
      ok: true,
      value: 'ALREADY_SETTLED',
    });
    expect((await state()).stock).toBe(product.stock);
  });

  it.each([
    ['another payment of the provider', { id: 'gw-other' }],
    ['an amount that is not the one charged', { amount_in_cents: 100 }],
    ['an unknown reference', { reference: 'tx-unknown' }],
    ['a status that is still pending', { status: 'PENDING' }],
  ])('ignores %s', async (_case, overrides) => {
    expect(await useCase.execute(event(overrides))).toEqual({
      ok: true,
      value: 'IGNORED',
    });
    expect((await state()).status).toBe('PENDING');
  });

  it('ignores other kinds of events', async () => {
    expect(await useCase.execute(event({}, 'nequi_token.updated'))).toEqual({
      ok: true,
      value: 'IGNORED',
    });
  });

  it('ignores a payment that never reached the provider', async () => {
    await transactions.save({
      ...pending,
      id: 'tx-2',
      reference: 'tx-2',
      gatewayTransactionId: undefined,
    });
    expect(await useCase.execute(event({ reference: 'tx-2' }))).toEqual({
      ok: true,
      value: 'IGNORED',
    });
  });

  it('rejects an unsigned event without touching anything', async () => {
    const result = await useCase.execute({ ...event(), signature: undefined });
    expect(result.ok).toBe(false);
    expect((await state()).status).toBe('PENDING');
  });
});
