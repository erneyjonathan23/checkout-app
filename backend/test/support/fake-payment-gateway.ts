import {
  AcceptanceTokens,
  CardPaymentRequest,
  GatewayPayment,
  PaymentGateway,
} from '../../src/transactions/application/ports/payment-gateway';
import { TransactionStatus } from '../../src/transactions/domain/transaction';
import {
  PaymentGatewayError,
  paymentGatewayError,
} from '../../src/transactions/domain/transaction-errors';
import { err, ok, Result } from '../../src/shared/domain/result';

export const ACCEPTANCE: AcceptanceTokens = {
  acceptanceToken: 'acceptance-token',
  termsUrl: 'https://example.com/terms.pdf',
  personalDataAuthToken: 'personal-data-token',
  personalDataAuthUrl: 'https://example.com/data.pdf',
};

/** Payment provider double: every answer can be set from the test. */
export class FakePaymentGateway extends PaymentGateway {
  createStatus: TransactionStatus | 'FAIL' = 'PENDING';
  pollStatus: TransactionStatus | 'FAIL' = 'APPROVED';
  acceptanceFails = false;
  readonly requests: CardPaymentRequest[] = [];
  polls = 0;

  getAcceptanceTokens(): Promise<
    Result<AcceptanceTokens, PaymentGatewayError>
  > {
    return Promise.resolve(
      this.acceptanceFails ? err(paymentGatewayError('down')) : ok(ACCEPTANCE),
    );
  }

  createCardPayment(
    request: CardPaymentRequest,
  ): Promise<Result<GatewayPayment, PaymentGatewayError>> {
    this.requests.push(request);
    return Promise.resolve(this.answer(this.createStatus));
  }

  getPayment(): Promise<Result<GatewayPayment, PaymentGatewayError>> {
    this.polls += 1;
    return Promise.resolve(this.answer(this.pollStatus));
  }

  private answer(
    status: TransactionStatus | 'FAIL',
  ): Result<GatewayPayment, PaymentGatewayError> {
    return status === 'FAIL'
      ? err(paymentGatewayError('HTTP 422'))
      : ok({ id: 'gw-1', status });
  }
}
