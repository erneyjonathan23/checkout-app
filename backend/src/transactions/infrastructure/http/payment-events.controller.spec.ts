import { UnauthorizedException } from '@nestjs/common';
import { err, ok } from '../../../shared/domain/result';
import { HandlePaymentEvent } from '../../application/handle-payment-event.use-case';
import { invalidPaymentEvent } from '../../domain/transaction-errors';
import { PaymentEventsController } from './payment-events.controller';

describe('PaymentEventsController', () => {
  const controllerFor = (
    result: Awaited<ReturnType<HandlePaymentEvent['execute']>>,
  ) =>
    new PaymentEventsController({
      execute: () => Promise.resolve(result),
    } as unknown as HandlePaymentEvent);

  it('answers with what happened to the event', async () => {
    await expect(controllerFor(ok('SETTLED')).receive({})).resolves.toEqual({
      outcome: 'SETTLED',
    });
  });

  it('answers 401 without saying why the signature failed', async () => {
    const receiving = controllerFor(
      err(invalidPaymentEvent('bad signature')),
    ).receive({});
    await expect(receiving).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(receiving).rejects.toThrow('Invalid event signature');
  });
});
