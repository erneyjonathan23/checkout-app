import { ok, Result } from '../../shared/domain/result';
import { TransactionRepository } from '../domain/transaction';
import { InvalidPaymentEvent } from '../domain/transaction-errors';
import { PaymentEventVerifier } from './ports/payment-event-verifier';
import { TransactionSettler } from './transaction-settler';

export type PaymentEventOutcome =
  /** The transaction got its final status from this notification. */
  | 'SETTLED'
  /** It already had it (creation or polling got there first). */
  | 'ALREADY_SETTLED'
  /** Not about one of our pending payments, or it does not match it. */
  | 'IGNORED';

/**
 * Webhook: the payment provider tells us a payment changed. It finishes
 * payments the customer stopped watching (closed the page), so stock and
 * deliveries never stay waiting.
 *
 * The signature proves who sent it, and the event must also match the
 * stored payment (provider id and amount): a real event of another payment
 * can't be replayed to approve this one.
 */
export class HandlePaymentEvent {
  constructor(
    private readonly verifier: PaymentEventVerifier,
    private readonly transactions: TransactionRepository,
    private readonly settler: TransactionSettler,
  ) {}

  async execute(
    payload: unknown,
  ): Promise<Result<PaymentEventOutcome, InvalidPaymentEvent>> {
    const verified = this.verifier.verify(payload);
    if (!verified.ok) return verified;
    const event = verified.value;

    if (event.type !== 'transaction.updated') return ok('IGNORED');
    const transaction = await this.transactions.findById(event.reference);
    if (
      !transaction ||
      transaction.gatewayTransactionId !== event.gatewayTransactionId ||
      transaction.amounts.totalInCents !== event.amountInCents
    ) {
      return ok('IGNORED');
    }
    if (transaction.status !== 'PENDING') return ok('ALREADY_SETTLED');
    if (event.status === 'PENDING') return ok('IGNORED');

    await this.settler.settle(
      transaction,
      event.status,
      event.gatewayTransactionId,
    );
    return ok('SETTLED');
  }
}
