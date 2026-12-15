import { Result } from '../../../shared/domain/result';
import { TransactionStatus } from '../../domain/transaction';
import { InvalidPaymentEvent } from '../../domain/transaction-errors';

/** A payment notification whose signature was checked. */
export interface PaymentEvent {
  /** e.g. transaction.updated */
  readonly type: string;
  readonly gatewayTransactionId: string;
  /** Our own reference (the transaction id). */
  readonly reference: string;
  readonly status: TransactionStatus;
  readonly amountInCents: number;
}

/**
 * Port: checks that a notification really comes from the payment provider
 * (its signature) and translates it to our terms.
 */
export abstract class PaymentEventVerifier {
  abstract verify(payload: unknown): Result<PaymentEvent, InvalidPaymentEvent>;
}
