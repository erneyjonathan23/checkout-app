export interface Address {
  readonly addressLine: string;
  readonly city: string;
  readonly region: string;
  readonly country: 'CO';
  readonly postalCode?: string;
}

/**
 * PENDING: waiting for the payment. ASSIGNED: paid, the product is reserved
 * for this customer. CANCELLED: the payment did not go through.
 */
export type DeliveryStatus = 'PENDING' | 'ASSIGNED' | 'CANCELLED';

export interface Delivery {
  readonly id: string;
  readonly transactionId: string;
  readonly productId: string;
  readonly customerId: string;
  readonly recipientName: string;
  readonly phoneNumber: string;
  readonly address: Address;
  readonly status: DeliveryStatus;
}

export abstract class DeliveryRepository {
  abstract save(delivery: Delivery): Promise<void>;
  abstract findByTransactionId(transactionId: string): Promise<Delivery | null>;
  /** One delivery per transaction. Does nothing if there is none. */
  abstract updateStatus(
    transactionId: string,
    status: DeliveryStatus,
  ): Promise<void>;
}
