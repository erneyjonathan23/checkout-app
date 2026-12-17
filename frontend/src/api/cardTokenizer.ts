import { config } from '../runtimeConfig';
import {
  CARD_MESSAGES,
  digitsOnly,
  parseExpiry,
  type CardErrors,
  type CardForm,
} from '../domain/card';
import { ApiError, requestJson } from './http';

/** The provider refused some card fields: says which, in our own words. */
export class CardRejectedError extends ApiError {
  readonly fields: CardErrors;

  constructor(fields: CardErrors) {
    super(422, 'Revisa los datos marcados de la tarjeta.');
    this.name = 'CardRejectedError';
    this.fields = fields;
  }
}

/** Provider field → form field. */
const FIELDS: Record<string, keyof CardForm> = {
  number: 'number',
  card_holder: 'holder',
  exp_month: 'expiry',
  exp_year: 'expiry',
  cvc: 'cvc',
};

/**
 * Reads which fields the provider refused (`error.messages`). Only the field
 * names are used: its texts may echo card data, so ours are shown instead.
 */
const rejectedFields = (body: unknown): CardErrors => {
  const messages = (body as { error?: { messages?: unknown } } | null)?.error
    ?.messages;
  const fields: CardErrors = {};
  if (messages && typeof messages === 'object') {
    for (const key of Object.keys(messages)) {
      const field = FIELDS[key];
      if (field) fields[field] = CARD_MESSAGES[field];
    }
  }
  return fields;
};

interface TokenResponse {
  data: { id: string };
}

/**
 * Sends the card straight from the browser to the payment provider with the
 * public key and gets back a token. Our API only ever sees the token.
 */
export const tokenizeCard = async (card: CardForm): Promise<string> => {
  const expiry = parseExpiry(card.expiry);
  if (!expiry) throw new ApiError(400, 'Fecha de vencimiento inválida');
  try {
    const response = await requestJson<TokenResponse>(
      `${config.paymentApiUrl}/tokens/cards`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.paymentPublicKey}` },
        body: JSON.stringify({
          number: digitsOnly(card.number),
          cvc: card.cvc,
          exp_month: expiry.month,
          exp_year: expiry.year,
          card_holder: card.holder.trim(),
        }),
      },
    );
    return response.data.id;
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    if (error instanceof ApiError && status === 422) {
      const fields = rejectedFields(error.body);
      if (Object.keys(fields).length > 0) throw new CardRejectedError(fields);
    }
    // The provider's message may echo card data: show a generic one.
    throw new ApiError(
      status,
      'No pudimos validar la tarjeta. Revisa los datos.',
    );
  }
};
