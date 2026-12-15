import { createHash } from 'node:crypto';
import { err, ok, Result } from '../../../shared/domain/result';
import {
  AcceptanceTokens,
  CardPaymentRequest,
  GatewayPayment,
  PaymentGateway,
} from '../../application/ports/payment-gateway';
import { TransactionStatus } from '../../domain/transaction';
import {
  PaymentGatewayError,
  paymentGatewayError,
} from '../../domain/transaction-errors';

export interface PaymentGatewayConfig {
  readonly baseUrl: string;
  readonly publicKey: string;
  readonly privateKey: string;
  readonly integritySecret: string;
  readonly timeoutMs: number;
}

type Fetch = typeof fetch;

interface Presigned {
  acceptance_token: string;
  permalink: string;
}

interface MerchantResponse {
  data: {
    presigned_acceptance: Presigned;
    presigned_personal_data_auth: Presigned;
  };
}

interface PaymentResponse {
  data: { id: string; status: string };
}

const KNOWN_STATUSES: readonly TransactionStatus[] = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
];

/** The provider's status in our terms; anything unknown is an ERROR. */
export const toStatus = (status: string): TransactionStatus =>
  KNOWN_STATUSES.includes(status as TransactionStatus)
    ? (status as TransactionStatus)
    : 'ERROR';

/**
 * Integrity signature required by the provider: SHA-256 of
 * reference + amount in cents + currency + integrity secret.
 */
export const integritySignature = (
  reference: string,
  amountInCents: number,
  currency: string,
  secret: string,
): string =>
  createHash('sha256')
    .update(`${reference}${amountInCents}${currency}${secret}`)
    .digest('hex');

/** Adapter for the payment provider's REST API. */
export class HttpPaymentGateway extends PaymentGateway {
  constructor(
    private readonly config: PaymentGatewayConfig,
    private readonly http: Fetch = fetch,
  ) {
    super();
  }

  async getAcceptanceTokens(): Promise<
    Result<AcceptanceTokens, PaymentGatewayError>
  > {
    const response = await this.request<MerchantResponse>(
      `/merchants/${this.config.publicKey}`,
      { method: 'GET' },
    );
    if (!response.ok) return response;
    const { presigned_acceptance: terms, presigned_personal_data_auth: data } =
      response.value.data;
    return ok({
      acceptanceToken: terms.acceptance_token,
      termsUrl: terms.permalink,
      personalDataAuthToken: data.acceptance_token,
      personalDataAuthUrl: data.permalink,
    });
  }

  async createCardPayment(
    request: CardPaymentRequest,
  ): Promise<Result<GatewayPayment, PaymentGatewayError>> {
    const body = {
      acceptance_token: request.acceptanceToken,
      accept_personal_auth: request.personalDataAuthToken,
      amount_in_cents: request.amountInCents,
      currency: request.currency,
      signature: integritySignature(
        request.reference,
        request.amountInCents,
        request.currency,
        this.config.integritySecret,
      ),
      customer_email: request.customerEmail,
      customer_data: {
        full_name: request.customerFullName,
        phone_number: request.customerPhoneNumber,
      },
      reference: request.reference,
      payment_method: {
        type: 'CARD',
        token: request.cardToken,
        installments: request.installments,
      },
    };
    const response = await this.request<PaymentResponse>('/transactions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.privateKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return response.ok ? ok(this.toPayment(response.value)) : response;
  }

  async getPayment(
    id: string,
  ): Promise<Result<GatewayPayment, PaymentGatewayError>> {
    const response = await this.request<PaymentResponse>(
      `/transactions/${encodeURIComponent(id)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${this.config.privateKey}` },
      },
    );
    return response.ok ? ok(this.toPayment(response.value)) : response;
  }

  private toPayment({ data }: PaymentResponse): GatewayPayment {
    return { id: data.id, status: toStatus(data.status) };
  }

  /** Never throws: network errors, timeouts and non-2xx become an err. */
  private async request<T>(
    path: string,
    init: RequestInit,
  ): Promise<Result<T, PaymentGatewayError>> {
    try {
      const response = await this.http(`${this.config.baseUrl}${path}`, {
        ...init,
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      if (!response.ok) {
        return err(paymentGatewayError(`HTTP ${response.status}`));
      }
      return ok((await response.json()) as T);
    } catch (error) {
      // A timeout is a DOMException, which is not always an Error instance.
      const reason =
        typeof error === 'object' && error !== null && 'name' in error
          ? String(error.name)
          : 'Unknown error';
      return err(paymentGatewayError(reason));
    }
  }
}
