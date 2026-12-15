import { ProductNotFound } from '../../products/domain/product';

export interface OutOfStock {
  readonly type: 'OUT_OF_STOCK';
  readonly productId: string;
  readonly requested: number;
}

export interface TransactionNotFound {
  readonly type: 'TRANSACTION_NOT_FOUND';
  readonly transactionId: string;
}

export interface PaymentGatewayError {
  readonly type: 'PAYMENT_GATEWAY_ERROR';
  readonly reason: string;
}

/** A payment notification without a valid signature. */
export interface InvalidPaymentEvent {
  readonly type: 'INVALID_PAYMENT_EVENT';
  readonly reason: string;
}

export const outOfStock = (
  productId: string,
  requested: number,
): OutOfStock => ({
  type: 'OUT_OF_STOCK',
  productId,
  requested,
});

export const transactionNotFound = (
  transactionId: string,
): TransactionNotFound => ({ type: 'TRANSACTION_NOT_FOUND', transactionId });

export const paymentGatewayError = (reason: string): PaymentGatewayError => ({
  type: 'PAYMENT_GATEWAY_ERROR',
  reason,
});

export const invalidPaymentEvent = (reason: string): InvalidPaymentEvent => ({
  type: 'INVALID_PAYMENT_EVENT',
  reason,
});

export type CheckoutError =
  | ProductNotFound
  | OutOfStock
  | TransactionNotFound
  | PaymentGatewayError
  | InvalidPaymentEvent;
