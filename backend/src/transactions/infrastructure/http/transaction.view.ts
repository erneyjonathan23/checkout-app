import { Delivery } from '../../../deliveries/domain/delivery';
import { Transaction } from '../../domain/transaction';

/**
 * What the API answers about a transaction. Leaves out the customer's
 * contact data and internal ids of other systems.
 */
export const toTransactionView = (
  transaction: Transaction,
  delivery: Delivery | null = null,
) => ({
  id: transaction.id,
  reference: transaction.reference,
  status: transaction.status,
  productId: transaction.productId,
  quantity: transaction.quantity,
  amounts: transaction.amounts,
  currency: transaction.currency,
  createdAt: transaction.createdAt,
  updatedAt: transaction.updatedAt,
  delivery: delivery && {
    status: delivery.status,
    recipientName: delivery.recipientName,
    city: delivery.address.city,
  },
});

export type TransactionView = ReturnType<typeof toTransactionView>;
