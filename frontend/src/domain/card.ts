export type CardBrand = 'VISA' | 'MASTERCARD';

export interface CardForm {
  number: string;
  holder: string;
  expiry: string;
  cvc: string;
}

export type CardErrors = Partial<Record<keyof CardForm, string>>;

/** What each card field asks for when it is wrong. */
export const CARD_MESSAGES: Record<keyof CardForm, string> = {
  number: 'Revisa el número de la tarjeta',
  holder: 'Escribe el nombre como aparece en la tarjeta (mínimo 5 letras)',
  expiry: 'Fecha inválida o vencida',
  cvc: 'Son 3 dígitos',
};

export const digitsOnly = (value: string): string => value.replace(/\D/g, '');

/** Visa: starts with 4. Mastercard: 51–55 or 2221–2720. */
export const detectBrand = (number: string): CardBrand | null => {
  const digits = digitsOnly(number);
  if (digits.startsWith('4')) return 'VISA';
  const firstTwo = Number(digits.slice(0, 2));
  const firstFour = Number(digits.slice(0, 4));
  if (firstTwo >= 51 && firstTwo <= 55) return 'MASTERCARD';
  if (digits.length >= 4 && firstFour >= 2221 && firstFour <= 2720) {
    return 'MASTERCARD';
  }
  return null;
};

/** Luhn checksum: catches most typos in a card number. */
export const passesLuhn = (number: string): boolean => {
  const digits = digitsOnly(number);
  if (digits.length === 0) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
};

/** "4242424242424242" → "4242 4242 4242 4242" (16 digits at most). */
export const formatCardNumber = (value: string): string =>
  digitsOnly(value)
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

/** "0829" → "08/29". */
export const formatExpiry = (value: string): string => {
  const digits = digitsOnly(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

export const parseExpiry = (
  expiry: string,
): { month: string; year: string } | null => {
  const match = /^(\d{2})\/(\d{2})$/.exec(expiry);
  return match ? { month: match[1], year: match[2] } : null;
};

/** Valid month, not expired and not more than 15 years ahead. */
export const isExpiryValid = (expiry: string, now: Date): boolean => {
  const parsed = parseExpiry(expiry);
  if (!parsed) return false;
  const month = Number(parsed.month);
  const year = 2000 + Number(parsed.year);
  if (month < 1 || month > 12) return false;
  const current = now.getFullYear() * 12 + now.getMonth();
  const card = year * 12 + (month - 1);
  return card >= current && card <= current + 15 * 12;
};

export const lastFour = (number: string): string =>
  digitsOnly(number).slice(-4);

/** Shortest cardholder name the payment provider accepts. */
export const MIN_HOLDER_LENGTH = 5;

export const validateCard = (card: CardForm, now: Date): CardErrors => {
  const errors: CardErrors = {};
  const digits = digitsOnly(card.number);
  if (digits.length !== 16 || !passesLuhn(digits)) {
    errors.number = CARD_MESSAGES.number;
  } else if (!detectBrand(digits)) {
    errors.number = 'Solo aceptamos Visa y Mastercard';
  }
  // The payment provider rejects holders shorter than 5 characters.
  if (card.holder.trim().length < MIN_HOLDER_LENGTH) {
    errors.holder = CARD_MESSAGES.holder;
  }
  if (!isExpiryValid(card.expiry, now)) {
    errors.expiry = CARD_MESSAGES.expiry;
  }
  if (!/^\d{3}$/.test(card.cvc)) {
    errors.cvc = CARD_MESSAGES.cvc;
  }
  return errors;
};
