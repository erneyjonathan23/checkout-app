import { Result } from '../../shared/domain/result';
import { PaymentGatewayError } from '../domain/transaction-errors';
import { AcceptanceTokens, PaymentGateway } from './ports/payment-gateway';

export class GetAcceptanceTokens {
  constructor(private readonly gateway: PaymentGateway) {}

  execute(): Promise<Result<AcceptanceTokens, PaymentGatewayError>> {
    return this.gateway.getAcceptanceTokens();
  }
}
