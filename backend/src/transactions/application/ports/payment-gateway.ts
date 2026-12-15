import { Result } from '../../../shared/domain/result';
import { TransactionStatus } from '../../domain/transaction';
import { PaymentGatewayError } from '../../domain/transaction-errors';

/**
 * Terms the customer must accept before paying, with links to read them.
 * Single use: the provider rejects a second payment with the same tokens,
 * so the frontend asks for new ones on every payment attempt.
 */
export interface AcceptanceTokens {
  readonly acceptanceToken: string;
  readonly termsUrl: string;
  readonly personalDataAuthToken: string;
  readonly personalDataAuthUrl: string;
}

export interface CardPaymentRequest {
  readonly reference: string;
  readonly amountInCents: number;
  readonly currency: 'COP';
  readonly customerEmail: string;
  readonly customerFullName: string;
  readonly customerPhoneNumber: string;
  /** Token created in the browser: the card number never reaches this API. */
  readonly cardToken: string;
  readonly installments: number;
  readonly acceptanceToken: string;
  readonly personalDataAuthToken: string;
}

export interface GatewayPayment {
  readonly id: string;
  readonly status: TransactionStatus;
}

/** Port to the payment provider. */
export abstract class PaymentGateway {
  abstract getAcceptanceTokens(): Promise<
    Result<AcceptanceTokens, PaymentGatewayError>
  >;
  abstract createCardPayment(
    request: CardPaymentRequest,
  ): Promise<Result<GatewayPayment, PaymentGatewayError>>;
  abstract getPayment(
    id: string,
  ): Promise<Result<GatewayPayment, PaymentGatewayError>>;
}
