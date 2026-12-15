import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { match } from '../../../shared/domain/result';
import {
  HandlePaymentEvent,
  PaymentEventOutcome,
} from '../../application/handle-payment-event.use-case';
import { toHttpException } from './checkout-error.mapper';

@ApiTags('webhooks')
@Controller('webhooks')
export class PaymentEventsController {
  constructor(private readonly handlePaymentEvent: HandlePaymentEvent) {}

  @Post('payments')
  @HttpCode(200)
  // The provider retries on errors: the per-client limit would drop them.
  @SkipThrottle()
  @ApiOperation({
    summary: 'Payment provider notification (transaction.updated)',
    description:
      'Signed by the provider with the events secret. Finishes payments the ' +
      'customer stopped watching. Answers 200 to every valid event, also the ' +
      'ones it ignores, so the provider stops retrying.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      example: {
        event: 'transaction.updated',
        data: {
          transaction: {
            id: '15113-1797350000-12345',
            reference: '3f1c2a9e-6b1d-4c3a-9f0e-1a2b3c4d5e99',
            status: 'APPROVED',
            amount_in_cents: 20090000,
          },
        },
        signature: {
          properties: [
            'transaction.id',
            'transaction.status',
            'transaction.amount_in_cents',
          ],
          checksum: '<sha256>',
        },
        timestamp: 1797350000,
      },
    },
  })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: {
        outcome: {
          type: 'string',
          enum: ['SETTLED', 'ALREADY_SETTLED', 'IGNORED'],
        },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Missing or wrong signature' })
  async receive(
    @Body() body: unknown,
  ): Promise<{ outcome: PaymentEventOutcome }> {
    return match(await this.handlePaymentEvent.execute(body), {
      ok: (outcome) => ({ outcome }),
      err: (error) => {
        throw toHttpException(error);
      },
    });
  }
}
