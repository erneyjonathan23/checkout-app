import { config } from '../runtimeConfig';
import { digitsOnly, parseExpiry, type CardForm } from '../domain/card';
import { ApiError, requestJson } from './http';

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
    // The provider's message may echo card data: show a generic one.
    const status = error instanceof ApiError ? error.status : 0;
    throw new ApiError(status, 'No pudimos validar la tarjeta. Revisa los datos.');
  }
};
