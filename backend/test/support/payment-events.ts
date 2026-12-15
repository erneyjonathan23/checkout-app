import { eventChecksum } from '../../src/transactions/infrastructure/payment/signed-payment-event.verifier';

export const EVENTS_SECRET = 'events_test_secret';

const PROPERTIES = [
  'transaction.id',
  'transaction.status',
  'transaction.amount_in_cents',
];

/** A webhook event signed the way the payment provider signs it. */
export const signedEvent = (
  transaction: {
    id: string;
    reference: string;
    status: string;
    amount_in_cents: number;
  },
  {
    secret = EVENTS_SECRET,
    event = 'transaction.updated',
    timestamp = 1797350000,
  } = {},
) => {
  const data = { transaction };
  return {
    event,
    data,
    environment: 'test',
    signature: {
      properties: PROPERTIES,
      checksum: eventChecksum(data, PROPERTIES, timestamp, secret) as string,
    },
    timestamp,
    sent_at: '2026-12-15T12:00:00.000Z',
  };
};
