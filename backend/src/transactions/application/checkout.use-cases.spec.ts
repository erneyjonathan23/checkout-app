import { FakePaymentGateway } from '../../../test/support/fake-payment-gateway';
import { InMemoryCustomerRepository } from '../../customers/infrastructure/in-memory-customer.repository';
import { InMemoryDeliveryRepository } from '../../deliveries/infrastructure/in-memory-delivery.repository';
import { Product, productNotFound } from '../../products/domain/product';
import { InMemoryProductRepository } from '../../products/infrastructure/persistence/in-memory-product.repository';
import { err } from '../../shared/domain/result';
import { Transaction } from '../domain/transaction';
import { outOfStock, transactionNotFound } from '../domain/transaction-errors';
import { InMemoryTransactionRepository } from '../infrastructure/persistence/in-memory-transaction.repository';
import {
  CreateTransaction,
  CreateTransactionInput,
} from './create-transaction.use-case';
import { GetAcceptanceTokens } from './get-acceptance-tokens.use-case';
import { GetTransaction } from './get-transaction.use-case';
import { TransactionSettler } from './transaction-settler';

const PRODUCT: Product = {
  id: '6f1b6c38-1111-4a1e-9c1e-000000000001',
  name: 'Test product',
  description: 'For tests',
  priceInCents: 1000000,
  currency: 'COP',
  stock: 2,
  imageUrl: '/images/test.webp',
};

const input = (overrides: Partial<CreateTransactionInput> = {}) =>
  ({
    productId: PRODUCT.id,
    quantity: 1,
    customer: {
      email: 'Ana@Example.com',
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
      acceptanceToken: 'acceptance-token',
      personalDataAuthToken: 'personal-data-token',
    },
    ...overrides,
  }) satisfies CreateTransactionInput;

const setup = () => {
  let ids = 0;
  const products = new InMemoryProductRepository([PRODUCT]);
  const customers = new InMemoryCustomerRepository(() => 'customer-1');
  const deliveries = new InMemoryDeliveryRepository();
  const transactions = new InMemoryTransactionRepository(
    () => new Date('2026-12-15T12:00:00Z'),
  );
  const gateway = new FakePaymentGateway();
  const settler = new TransactionSettler(transactions, products, deliveries);
  const create = new CreateTransaction({
    products,
    customers,
    deliveries,
    transactions,
    gateway,
    settler,
    fees: { baseFeeInCents: 300000, deliveryFeeInCents: 800000 },
    newId: () => `id-${++ids}`,
    now: () => new Date('2026-12-15T11:00:00Z'),
  });
  const get = new GetTransaction(transactions, deliveries, gateway, settler);
  const stock = async () => (await products.findById(PRODUCT.id))?.stock;
  return { create, get, gateway, deliveries, transactions, settler, stock };
};

const created = async (
  create: CreateTransaction,
  data = input(),
): Promise<Transaction> => {
  const result = await create.execute(data);
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.type}`);
  return result.value;
};

const transactionWithoutDelivery = async (
  transactions: InMemoryTransactionRepository,
): Promise<Transaction> => {
  const orphan: Transaction = {
    id: 'orphan',
    reference: 'orphan',
    productId: PRODUCT.id,
    customerId: 'customer-1',
    quantity: 1,
    amounts: {
      productInCents: 1,
      baseFeeInCents: 0,
      deliveryFeeInCents: 0,
      totalInCents: 1,
    },
    currency: 'COP',
    status: 'PENDING',
    createdAt: '2026-12-15T11:00:00.000Z',
    updatedAt: '2026-12-15T11:00:00.000Z',
  };
  await transactions.save(orphan);
  return orphan;
};

describe('CreateTransaction', () => {
  it('fails with PRODUCT_NOT_FOUND for an unknown product', async () => {
    const { create, gateway } = setup();
    await expect(
      create.execute(input({ productId: 'missing' })),
    ).resolves.toEqual(err(productNotFound('missing')));
    expect(gateway.requests).toHaveLength(0);
  });

  it('fails with OUT_OF_STOCK before charging the card', async () => {
    const { create, gateway, stock } = setup();
    await expect(create.execute(input({ quantity: 3 }))).resolves.toEqual(
      err(outOfStock(PRODUCT.id, 3)),
    );
    expect(gateway.requests).toHaveLength(0);
    expect(await stock()).toBe(2);
  });

  it('saves a PENDING transaction, reserves stock and charges the total', async () => {
    const { create, gateway, deliveries, stock } = setup();
    const transaction = await created(create, input({ quantity: 2 }));

    expect(transaction).toEqual({
      id: 'id-1',
      reference: 'id-1',
      productId: PRODUCT.id,
      customerId: 'customer-1',
      quantity: 2,
      amounts: {
        productInCents: 2000000,
        baseFeeInCents: 300000,
        deliveryFeeInCents: 800000,
        totalInCents: 3100000,
      },
      currency: 'COP',
      status: 'PENDING',
      gatewayTransactionId: 'gw-1',
      createdAt: '2026-12-15T11:00:00.000Z',
      updatedAt: '2026-12-15T12:00:00.000Z',
    });
    expect(await stock()).toBe(0);
    expect(gateway.requests[0]).toMatchObject({
      reference: 'id-1',
      amountInCents: 3100000,
      currency: 'COP',
      cardToken: 'tok_test',
      customerEmail: 'Ana@Example.com',
    });
    expect(await deliveries.findByTransactionId('id-1')).toMatchObject({
      id: 'id-2',
      status: 'PENDING',
      address: { city: 'Medellín', country: 'CO' },
    });
  });

  it('assigns the delivery when the payment is approved at once', async () => {
    const { create, gateway, deliveries, stock } = setup();
    gateway.createStatus = 'APPROVED';
    const transaction = await created(create);

    expect(transaction.status).toBe('APPROVED');
    expect(await stock()).toBe(1);
    expect((await deliveries.findByTransactionId('id-1'))?.status).toBe(
      'ASSIGNED',
    );
  });

  it('gives the stock back when the payment is declined', async () => {
    const { create, gateway, deliveries, stock } = setup();
    gateway.createStatus = 'DECLINED';
    const transaction = await created(create);

    expect(transaction.status).toBe('DECLINED');
    expect(await stock()).toBe(2);
    expect((await deliveries.findByTransactionId('id-1'))?.status).toBe(
      'CANCELLED',
    );
  });

  it('ends in ERROR and gives the stock back if the provider fails', async () => {
    const { create, gateway, stock } = setup();
    gateway.createStatus = 'FAIL';
    const transaction = await created(create);

    expect(transaction.status).toBe('ERROR');
    expect(transaction.gatewayTransactionId).toBeUndefined();
    expect(await stock()).toBe(2);
  });

  it('uses real ids and clock by default', async () => {
    const products = new InMemoryProductRepository([PRODUCT]);
    const deliveries = new InMemoryDeliveryRepository();
    const transactions = new InMemoryTransactionRepository();
    const create = new CreateTransaction({
      products,
      customers: new InMemoryCustomerRepository(),
      deliveries,
      transactions,
      gateway: new FakePaymentGateway(),
      settler: new TransactionSettler(transactions, products, deliveries),
      fees: { baseFeeInCents: 0, deliveryFeeInCents: 0 },
    });
    const transaction = await created(create);
    expect(transaction.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.parse(transaction.createdAt)).not.toBeNaN();
  });
});

describe('GetTransaction', () => {
  it('fails with TRANSACTION_NOT_FOUND for an unknown id', async () => {
    const { get } = setup();
    await expect(get.execute('missing')).resolves.toEqual(
      err(transactionNotFound('missing')),
    );
  });

  it('settles a PENDING transaction with the provider answer', async () => {
    const { create, get, gateway, stock } = setup();
    await created(create);
    gateway.pollStatus = 'APPROVED';

    const result = await get.execute('id-1');

    expect(result.ok && result.value.transaction.status).toBe('APPROVED');
    expect(result.ok && result.value.delivery?.status).toBe('ASSIGNED');
    expect(await stock()).toBe(1);
  });

  it('keeps PENDING while the provider has no news or cannot answer', async () => {
    const { create, get, gateway } = setup();
    await created(create);

    for (const status of ['PENDING', 'FAIL'] as const) {
      gateway.pollStatus = status;
      const result = await get.execute('id-1');
      expect(result.ok && result.value.transaction.status).toBe('PENDING');
    }
    expect(gateway.polls).toBe(2);
  });

  it('does not ask the provider again once the status is final', async () => {
    const { create, get, gateway } = setup();
    gateway.createStatus = 'DECLINED';
    await created(create);

    const result = await get.execute('id-1');

    expect(result.ok && result.value.transaction.status).toBe('DECLINED');
    expect(gateway.polls).toBe(0);
  });

  it('does not poll a PENDING transaction that never reached the provider', async () => {
    const { get, gateway, transactions } = setup();
    await transactionWithoutDelivery(transactions);

    const result = await get.execute('orphan');

    expect(result.ok && result.value.delivery).toBeNull();
    expect(gateway.polls).toBe(0);
  });
});

describe('TransactionSettler', () => {
  it('applies the side effects only once when two requests race', async () => {
    const { create, settler, stock } = setup();
    const transaction = await created(create);

    const [first, second] = await Promise.all([
      settler.settle(transaction, 'DECLINED'),
      settler.settle(transaction, 'DECLINED'),
    ]);

    expect(first.status).toBe('DECLINED');
    expect(second.status).toBe('DECLINED');
    expect(await stock()).toBe(2);
  });

  it('returns the given transaction if it vanished', async () => {
    const { create, settler, transactions } = setup();
    const transaction = await created(create);
    jest.spyOn(transactions, 'updateIfPending').mockResolvedValue(null);
    jest.spyOn(transactions, 'findById').mockResolvedValue(null);

    await expect(settler.settle(transaction, 'APPROVED')).resolves.toBe(
      transaction,
    );
  });

  it.each(['APPROVED', 'DECLINED'] as const)(
    'settles as %s even if the delivery is missing',
    async (status) => {
      const { settler, transactions, deliveries } = setup();
      const orphan = await transactionWithoutDelivery(transactions);

      const settled = await settler.settle(orphan, status);

      expect(settled.status).toBe(status);
      await expect(
        deliveries.findByTransactionId(orphan.id),
      ).resolves.toBeNull();
    },
  );
});

describe('GetAcceptanceTokens', () => {
  it('returns the provider terms', async () => {
    const { gateway } = setup();
    const result = await new GetAcceptanceTokens(gateway).execute();
    expect(result.ok && result.value.acceptanceToken).toBe('acceptance-token');
  });
});
