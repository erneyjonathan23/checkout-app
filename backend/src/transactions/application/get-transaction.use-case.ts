import { Delivery, DeliveryRepository } from '../../deliveries/domain/delivery';
import { fromNullable, map, Result } from '../../shared/domain/result';
import {
  isFinal,
  Transaction,
  TransactionRepository,
} from '../domain/transaction';
import {
  TransactionNotFound,
  transactionNotFound,
} from '../domain/transaction-errors';
import { PaymentGateway } from './ports/payment-gateway';
import { TransactionSettler } from './transaction-settler';

export interface TransactionDetails {
  readonly transaction: Transaction;
  readonly delivery: Delivery | null;
}

/**
 * Returns the transaction and, while it is PENDING, asks the payment provider
 * for news. The frontend polls this endpoint until the status is final.
 */
export class GetTransaction {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly deliveries: DeliveryRepository,
    private readonly gateway: PaymentGateway,
    private readonly settler: TransactionSettler,
  ) {}

  async execute(
    id: string,
  ): Promise<Result<TransactionDetails, TransactionNotFound>> {
    const found = fromNullable(await this.transactions.findById(id), () =>
      transactionNotFound(id),
    );
    if (!found.ok) return found;

    const transaction = await this.refresh(found.value);
    const delivery = await this.deliveries.findByTransactionId(id);
    return map(found, () => ({ transaction, delivery }));
  }

  private async refresh(transaction: Transaction): Promise<Transaction> {
    if (isFinal(transaction.status) || !transaction.gatewayTransactionId) {
      return transaction;
    }
    const payment = await this.gateway.getPayment(
      transaction.gatewayTransactionId,
    );
    // If the provider cannot answer now, keep PENDING: the next poll retries.
    if (!payment.ok || payment.value.status === 'PENDING') return transaction;
    return this.settler.settle(transaction, payment.value.status);
  }
}
