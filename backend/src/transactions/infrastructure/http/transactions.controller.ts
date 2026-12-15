import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { match } from '../../../shared/domain/result';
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
  getFees(): Fees {
    return this.fees;
  }

  /** Terms the customer accepts before paying (step 2 of the checkout). */
  @Get('acceptance-tokens')
  async acceptanceTokens(): Promise<AcceptanceTokens> {
    return match(await this.getAcceptanceTokens.execute(), {
      ok: (tokens) => tokens,
      err: (error) => {
        throw toHttpException(error);
      },
    });
  }

  @Post('transactions')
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
