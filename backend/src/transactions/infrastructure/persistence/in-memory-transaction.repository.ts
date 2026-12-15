import {
  Transaction,
  TransactionPatch,
  TransactionRepository,
} from '../../domain/transaction';

export class InMemoryTransactionRepository extends TransactionRepository {
  private readonly transactions = new Map<string, Transaction>();

  constructor(private readonly now: () => Date = () => new Date()) {
    super();
  }

  save(transaction: Transaction): Promise<void> {
    this.transactions.set(transaction.id, transaction);
    return Promise.resolve();
  }

  findById(id: string): Promise<Transaction | null> {
    return Promise.resolve(this.transactions.get(id) ?? null);
  }

  updateIfPending(
    id: string,
    patch: TransactionPatch,
  ): Promise<Transaction | null> {
    const current = this.transactions.get(id);
    if (!current || current.status !== 'PENDING') return Promise.resolve(null);
    const updated: Transaction = {
      ...current,
      ...patch,
      updatedAt: this.now().toISOString(),
    };
    this.transactions.set(id, updated);
    return Promise.resolve(updated);
  }
}
