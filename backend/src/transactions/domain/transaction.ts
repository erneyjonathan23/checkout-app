export type TransactionStatus =
  'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

export const isFinal = (status: TransactionStatus): boolean =>
  status !== 'PENDING';

/** Every amount is in cents of COP. */
export interface Amounts {
  readonly productInCents: number;
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly totalInCents: number;
}

export interface Fees {
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
}

export const calculateAmounts = (
  unitPriceInCents: number,
  quantity: number,
  fees: Fees,
): Amounts => {
  const productInCents = unitPriceInCents * quantity;
  return {
    productInCents,
    baseFeeInCents: fees.baseFeeInCents,
    deliveryFeeInCents: fees.deliveryFeeInCents,
    totalInCents:
      productInCents + fees.baseFeeInCents + fees.deliveryFeeInCents,
  };
};

export interface Transaction {
  readonly id: string;
  /** Our own unique reference, sent to the payment provider. */
  readonly reference: string;
  readonly productId: string;
  readonly customerId: string;
  readonly quantity: number;
  readonly amounts: Amounts;
  readonly currency: 'COP';
  readonly status: TransactionStatus;
  readonly gatewayTransactionId?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type TransactionPatch = Partial<
  Pick<Transaction, 'status' | 'gatewayTransactionId'>
>;

export abstract class TransactionRepository {
  abstract save(transaction: Transaction): Promise<void>;
  abstract findById(id: string): Promise<Transaction | null>;
  /**
   * Applies the patch only while the transaction is still PENDING, atomically.
   * Returns null when it was already settled: whoever gets null must not
   * repeat the side effects (stock, delivery).
   */
  abstract updateIfPending(
    id: string,
    patch: TransactionPatch,
  ): Promise<Transaction | null>;
}
