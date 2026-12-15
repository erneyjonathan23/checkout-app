import { createHash } from 'node:crypto';
import {
  EVENTS_SECRET,
  signedEvent,
} from '../../../../test/support/payment-events';
import {
  eventChecksum,
  SignedPaymentEventVerifier,
} from './signed-payment-event.verifier';

const transaction = {
  id: '1234-1797350000-1',
  reference: 'ref-1',
  status: 'APPROVED',
  amount_in_cents: 20090000,
};

describe('eventChecksum', () => {
  it('hashes the signed values, the timestamp and the secret, in order', () => {
    const expected = createHash('sha256')
      .update('1234-1797350000-1APPROVED201000001797350000secret')
      .digest('hex');
    expect(
      eventChecksum(
        { transaction: { ...transaction, amount_in_cents: 20100000 } },
        ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'],
        1797350000,
        'secret',
      ),
    ).toBe(expected);
  });

  it('has no checksum when a signed property is missing', () => {
    expect(
      eventChecksum({ transaction }, ['transaction.missing'], 1, 's'),
    ).toBeUndefined();
    expect(
      eventChecksum({ transaction: null }, ['transaction.id'], 1, 's'),
    ).toBeUndefined();
  });
});

describe('SignedPaymentEventVerifier', () => {
  const verifier = new SignedPaymentEventVerifier(EVENTS_SECRET);

  it('accepts a signed event and translates it', () => {
    expect(verifier.verify(signedEvent(transaction))).toEqual({
      ok: true,
      value: {
        type: 'transaction.updated',
        gatewayTransactionId: '1234-1797350000-1',
        reference: 'ref-1',
        status: 'APPROVED',
        amountInCents: 20090000,
      },
    });
  });

  it('accepts the checksum in upper case', () => {
    const event = signedEvent(transaction);
    event.signature.checksum = event.signature.checksum.toUpperCase();
    expect(verifier.verify(event).ok).toBe(true);
  });

  it('turns an unknown status into ERROR', () => {
    const result = verifier.verify(
      signedEvent({ ...transaction, status: 'SOMETHING_NEW' }),
    );
    expect(result.ok && result.value.status).toBe('ERROR');
  });

  const rejects = (payload: unknown, reason: string) => {
    expect(verifier.verify(payload)).toEqual({
      ok: false,
      error: { type: 'INVALID_PAYMENT_EVENT', reason },
    });
  };

  it('rejects an event signed with another secret', () => {
    rejects(
      signedEvent(transaction, { secret: 'not-the-secret' }),
      'bad signature',
    );
  });

  it('rejects an event changed after it was signed', () => {
    const event = signedEvent(transaction);
    event.data.transaction.status = 'DECLINED';
    rejects(event, 'bad signature');
  });

  it('rejects a signature that does not cover the status', () => {
    const event = signedEvent(transaction);
    event.signature.properties = [
      'transaction.id',
      'transaction.amount_in_cents',
    ];
    rejects(event, 'signature does not cover the payment');
  });

  it('rejects a signature over a property the event lacks', () => {
    const event = signedEvent(transaction);
    event.signature.properties = [
      ...event.signature.properties,
      'transaction.payment_method_type',
    ];
    rejects(event, 'bad signature');
  });

  it.each([
    [null],
    ['text'],
    [{ event: 'transaction.updated' }],
    [{ ...signedEvent(transaction), timestamp: 'yesterday' }],
    [
      {
        ...signedEvent(transaction),
        signature: { properties: ['transaction.id'], checksum: 'short' },
      },
    ],
  ])('rejects a malformed event: %p', (payload) => {
    rejects(payload, 'malformed event');
  });

  it('refuses everything when the events secret is not configured', () => {
    expect(
      new SignedPaymentEventVerifier(undefined).verify(
        signedEvent(transaction),
      ),
    ).toEqual({
      ok: false,
      error: {
        type: 'INVALID_PAYMENT_EVENT',
        reason: 'events secret not configured',
      },
    });
  });
});
