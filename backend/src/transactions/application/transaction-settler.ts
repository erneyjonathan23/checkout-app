import { DeliveryRepository } from '../../deliveries/domain/delivery';
import { ProductRepository } from '../../products/domain/product.repository';
import {
  Transaction,
  TransactionRepository,
  TransactionStatus,
} from '../domain/transaction';

/**
 * Applies the payment result once: updates the transaction and then the
 * delivery and the stock. The stock was reserved when the transaction was
 * created, so an approved payment keeps it and any other result gives it back.
 */
export class TransactionSettler {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly products: ProductRepository,
    private readonly deliveries: DeliveryRepository,
  ) {}

  async settle(
    transaction: Transaction,
    status: TransactionStatus,
    gatewayTransactionId?: string,
  ): Promise<Transaction> {
    const patch = gatewayTransactionId
      ? { status, gatewayTransactionId }
      : { status };
    const updated = await this.transactions.updateIfPending(
      transaction.id,
      patch,
    );

    // Already settled by another request (polling and creation can race):
    // its side effects were applied there, so return the stored state.
    if (!updated) {
      return (await this.transactions.findById(transaction.id)) ?? transaction;
    }
    if (status === 'PENDING') return updated;

    const delivery = await this.deliveries.findByTransactionId(transaction.id);
    if (status === 'APPROVED') {
      if (delivery) await this.deliveries.updateStatus(delivery.id, 'ASSIGNED');
    } else {
      await this.products.releaseStock(
        transaction.productId,
        transaction.quantity,
      );
      if (delivery)
        await this.deliveries.updateStatus(delivery.id, 'CANCELLED');
    }
    return updated;
  }
}
