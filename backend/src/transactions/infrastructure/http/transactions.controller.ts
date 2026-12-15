import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { match } from '../../../shared/domain/result';
import {
  acceptanceSchema,
  feesSchema,
  fromZod,
  transactionSchema,
} from '../../../shared/infrastructure/openapi';
import { ZodValidationPipe } from '../../../shared/infrastructure/zod-validation.pipe';
import { CreateTransaction } from '../../application/create-transaction.use-case';
import { GetAcceptanceTokens } from '../../application/get-acceptance-tokens.use-case';
import { GetTransaction } from '../../application/get-transaction.use-case';
import { AcceptanceTokens } from '../../application/ports/payment-gateway';
import type { Fees } from '../../domain/transaction';
import { toHttpException } from './checkout-error.mapper';
import { createTransactionSchema } from './create-transaction.schema';
import { toTransactionView, TransactionView } from './transaction.view';

export const FEES = Symbol('FEES');

@ApiTags('checkout')
@Controller()
export class TransactionsController {
  constructor(
    private readonly createTransaction: CreateTransaction,
    private readonly getTransaction: GetTransaction,
    private readonly getAcceptanceTokens: GetAcceptanceTokens,
    @Inject(FEES) private readonly fees: Fees,
  ) {}

  /** Fees shown in the summary; the API charges these same values. */
  @Get('fees')
  @ApiOperation({ summary: 'Base fee and delivery fee added to every payment' })
  @ApiOkResponse({ schema: feesSchema })
  getFees(): Fees {
    return this.fees;
  }

  /** Terms the customer accepts before paying (step 2 of the checkout). */
  @Get('acceptance-tokens')
  @ApiOperation({ summary: 'Terms the customer accepts before paying' })
  @ApiOkResponse({ schema: acceptanceSchema })
  @ApiResponse({ status: 502, description: 'The payment provider is down' })
  async acceptanceTokens(): Promise<AcceptanceTokens> {
    return match(await this.getAcceptanceTokens.execute(), {
      ok: (tokens) => tokens,
      err: (error) => {
        throw toHttpException(error);
      },
    });
  }

  @Post('transactions')
  // Paying is the costly path: at most 10 attempts a minute per client.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Reserve stock, create the PENDING transaction and charge the card',
    description:
      'The card must be tokenized in the browser first: this API only ' +
      'accepts the token and rejects any unknown field.',
  })
  @ApiBody({ schema: fromZod(createTransactionSchema) })
  @ApiResponse({ status: 201, schema: transactionSchema })
  @ApiResponse({ status: 400, description: 'Invalid body' })
  @ApiResponse({ status: 404, description: 'Unknown product' })
  @ApiResponse({ status: 409, description: 'Not enough stock' })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  async create(
    @Body(new ZodValidationPipe(createTransactionSchema))
    body: z.infer<typeof createTransactionSchema>,
  ): Promise<TransactionView> {
    return match(await this.createTransaction.execute(body), {
      ok: (transaction) => toTransactionView(transaction),
      err: (error) => {
        throw toHttpException(error);
      },
    });
  }

  @Get('transactions/:id')
  @ApiOperation({
    summary: 'Transaction and delivery status',
    description: 'While PENDING, asks the payment provider for news.',
  })
  @ApiOkResponse({ schema: transactionSchema })
  @ApiResponse({ status: 404, description: 'Unknown transaction' })
  async findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<TransactionView> {
    return match(await this.getTransaction.execute(id), {
      ok: ({ transaction, delivery }) =>
        toTransactionView(transaction, delivery),
      err: (error) => {
        throw toHttpException(error);
      },
    });
  }
}
