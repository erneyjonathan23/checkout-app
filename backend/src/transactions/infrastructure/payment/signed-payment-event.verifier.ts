import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { err, ok, Result } from '../../../shared/domain/result';
import {
  PaymentEvent,
  PaymentEventVerifier,
} from '../../application/ports/payment-event-verifier';
import {
  InvalidPaymentEvent,
  invalidPaymentEvent,
} from '../../domain/transaction-errors';
import { toStatus } from './http-payment-gateway';

const eventSchema = z.object({
  event: z.string(),
  data: z.object({
    transaction: z.object({
      id: z.string().min(1),
      reference: z.string().min(1),
      status: z.string().min(1),
      amount_in_cents: z.number().int().nonnegative(),
    }),
  }),
  signature: z.object({
    properties: z.array(z.string().min(1)).min(1),
    checksum: z.string().regex(/^[0-9a-fA-F]{64}$/),
  }),
  timestamp: z.number().int().nonnegative(),
});

/** The signature must cover at least who paid what and how it ended. */
const MUST_SIGN = [
  'transaction.id',
  'transaction.status',
  'transaction.amount_in_cents',
];

const valueAt = (data: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (node, key) =>
        node !== null && typeof node === 'object'
          ? (node as Record<string, unknown>)[key]
          : undefined,
      data,
    );

/**
 * Provider's event checksum: SHA-256 of the values of the signed properties
 * (in the order the event lists them), then the timestamp, then the events
 * secret.
 */
export const eventChecksum = (
  data: unknown,
  properties: readonly string[],
  timestamp: number,
  secret: string,
): string | undefined => {
  const values = properties.map((path) => valueAt(data, path));
  if (values.some((value) => value === undefined || value === null)) {
    return undefined;
  }
  return createHash('sha256')
    .update(`${values.map(String).join('')}${timestamp}${secret}`)
    .digest('hex');
};

const sameHex = (a: string, b: string): boolean =>
  timingSafeEqual(Buffer.from(a.toLowerCase()), Buffer.from(b.toLowerCase()));

/** Adapter: verifies the provider's signed webhook events. */
export class SignedPaymentEventVerifier extends PaymentEventVerifier {
  /** Without the events secret every event is refused. */
  constructor(private readonly eventsSecret: string | undefined) {
    super();
  }

  verify(payload: unknown): Result<PaymentEvent, InvalidPaymentEvent> {
    if (!this.eventsSecret) {
      return err(invalidPaymentEvent('events secret not configured'));
    }
    const parsed = eventSchema.safeParse(payload);
    if (!parsed.success) return err(invalidPaymentEvent('malformed event'));
    const { event, data, signature, timestamp } = parsed.data;

    if (!MUST_SIGN.every((path) => signature.properties.includes(path))) {
      return err(invalidPaymentEvent('signature does not cover the payment'));
    }
    const expected = eventChecksum(
      data,
      signature.properties,
      timestamp,
      this.eventsSecret,
    );
    if (!expected || !sameHex(expected, signature.checksum)) {
      return err(invalidPaymentEvent('bad signature'));
    }

    const { transaction } = data;
    return ok({
      type: event,
      gatewayTransactionId: transaction.id,
      reference: transaction.reference,
      status: toStatus(transaction.status),
      amountInCents: transaction.amount_in_cents,
    });
  }
}
