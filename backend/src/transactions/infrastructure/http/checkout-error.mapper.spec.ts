import { HttpStatus } from '@nestjs/common';
import { productNotFound } from '../../../products/domain/product';
import {
  outOfStock,
  paymentGatewayError,
  transactionNotFound,
} from '../../domain/transaction-errors';
import { toHttpException } from './checkout-error.mapper';

describe('toHttpException', () => {
  it.each([
    [productNotFound('p'), HttpStatus.NOT_FOUND],
    [transactionNotFound('t'), HttpStatus.NOT_FOUND],
    [outOfStock('p', 2), HttpStatus.CONFLICT],
    [paymentGatewayError('down'), HttpStatus.BAD_GATEWAY],
  ])('maps %o to HTTP %i', (error, status) => {
    expect(toHttpException(error).getStatus()).toBe(status);
  });
});
