import { Transaction } from '../../domain/transaction';
import { InMemoryTransactionRepository } from './in-memory-transaction.repository';

const TRANSACTION: Transaction = {
  id: 't-1',
  reference: 't-1',
  productId: 'p-1',
  customerId: 'c-1',
  quantity: 1,
  amounts: {
    productInCents: 100,
    baseFeeInCents: 0,
    deliveryFeeInCents: 0,
    totalInCents: 100,
  },
  currency: 'COP',
  status: 'PENDING',
  createdAt: '2026-12-15T11:00:00.000Z',
  updatedAt: '2026-12-15T11:00:00.000Z',
};

describe('InMemoryTransactionRepository', () => {
  it('updates only while PENDING', async () => {
    const repository = new InMemoryTransactionRepository(
      () => new Date('2026-12-15T12:00:00Z'),
    );
    await repository.save(TRANSACTION);

    await expect(
      repository.updateIfPending('t-1', { status: 'APPROVED' }),
    ).resolves.toMatchObject({
      status: 'APPROVED',
      updatedAt: '2026-12-15T12:00:00.000Z',
    });
    await expect(
      repository.updateIfPending('t-1', { status: 'DECLINED' }),
    ).resolves.toBeNull();
    await expect(
      repository.updateIfPending('missing', { status: 'DECLINED' }),
    ).resolves.toBeNull();
    await expect(repository.findById('t-1')).resolves.toMatchObject({
      status: 'APPROVED',
    });
    await expect(repository.findById('missing')).resolves.toBeNull();
  });

  it('uses the real clock by default', async () => {
    const repository = new InMemoryTransactionRepository();
    await repository.save(TRANSACTION);
    const updated = await repository.updateIfPending('t-1', {
      status: 'ERROR',
    });
    expect(updated?.updatedAt).not.toBe(TRANSACTION.updatedAt);
  });
});
