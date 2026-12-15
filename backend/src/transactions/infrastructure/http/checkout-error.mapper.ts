import {
  BadGatewayException,
  ConflictException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { CheckoutError } from '../../domain/transaction-errors';

/** The only place where domain errors become HTTP status codes. */
export const toHttpException = (error: CheckoutError): HttpException => {
  switch (error.type) {
    case 'PRODUCT_NOT_FOUND':
      return new NotFoundException(`Product ${error.productId} not found`);
    case 'TRANSACTION_NOT_FOUND':
      return new NotFoundException(
        `Transaction ${error.transactionId} not found`,
      );
    case 'OUT_OF_STOCK':
      return new ConflictException({
        message: 'Not enough stock',
        code: error.type,
      });
    case 'PAYMENT_GATEWAY_ERROR':
      return new BadGatewayException('The payment provider is not available');
    case 'INVALID_PAYMENT_EVENT':
      // The reason stays in the server: no hints for whoever forges events.
      return new UnauthorizedException('Invalid event signature');
  }
};
