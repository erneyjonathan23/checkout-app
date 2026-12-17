import {
  detectBrand,
  formatCardNumber,
  formatExpiry,
  isExpiryValid,
  lastFour,
  parseExpiry,
  passesLuhn,
  validateCard,
} from './card';

const NOW = new Date('2026-12-15T12:00:00');

describe('detectBrand', () => {
  it.each([
    ['4242 4242 4242 4242', 'VISA'],
    ['4', 'VISA'],
    ['5105 1051 0510 5100', 'MASTERCARD'],
    ['55', 'MASTERCARD'],
    ['2221 0000 0000 0009', 'MASTERCARD'],
    ['2720 9900 0000 0000', 'MASTERCARD'],
    ['2220', null],
    ['2721', null],
    ['222', null],
    ['3782 822463 10005', null],
    ['', null],
  ])('%s → %s', (number, brand) => {
    expect(detectBrand(number)).toBe(brand);
  });
});

describe('passesLuhn', () => {
  it('accepts valid numbers and rejects typos', () => {
    expect(passesLuhn('4242424242424242')).toBe(true);
    expect(passesLuhn('5105105105105100')).toBe(true);
    expect(passesLuhn('4242424242424241')).toBe(false);
    expect(passesLuhn('')).toBe(false);
  });
});

describe('formatting', () => {
  it('groups the number in fours and stops at 16 digits', () => {
    expect(formatCardNumber('4242abc42424242424242999')).toBe(
      '4242 4242 4242 4242',
    );
    expect(formatCardNumber('42424')).toBe('4242 4');
  });

  it('formats the expiry as MM/YY', () => {
    expect(formatExpiry('0')).toBe('0');
    expect(formatExpiry('08')).toBe('08');
    expect(formatExpiry('0829')).toBe('08/29');
    expect(formatExpiry('08/295')).toBe('08/29');
  });

  it('parses the expiry and the last four digits', () => {
    expect(parseExpiry('08/29')).toEqual({ month: '08', year: '29' });
    expect(parseExpiry('8/29')).toBeNull();
    expect(lastFour('4242 4242 4242 1234')).toBe('1234');
  });
});

describe('isExpiryValid', () => {
  it.each([
    ['12/26', true],
    ['01/27', true],
    ['11/26', false],
    ['13/27', false],
    ['00/27', false],
    ['12/41', true],
    ['01/42', false],
    ['1226', false],
  ])('%s → %s', (expiry, valid) => {
    expect(isExpiryValid(expiry, NOW)).toBe(valid);
  });
});

describe('validateCard', () => {
  const valid = {
    number: '4242 4242 4242 4242',
    holder: 'Ana Pérez',
    expiry: '08/29',
    cvc: '123',
  };

  it('accepts a valid Visa', () => {
    expect(validateCard(valid, NOW)).toEqual({});
  });

  it('reports every invalid field', () => {
    expect(
      validateCard(
        { number: '4242 4242', holder: ' A ', expiry: '01/20', cvc: '12' },
        NOW,
      ),
    ).toEqual({
      number: 'Revisa el número de la tarjeta',
      holder: 'Escribe el nombre como aparece en la tarjeta (mínimo 5 letras)',
      expiry: 'Fecha inválida o vencida',
      cvc: 'Son 3 dígitos',
    });
  });

  it('asks for at least 5 characters in the cardholder name', () => {
    expect(validateCard({ ...valid, holder: ' gfyg ' }, NOW)).toEqual({
      holder: 'Escribe el nombre como aparece en la tarjeta (mínimo 5 letras)',
    });
    expect(validateCard({ ...valid, holder: 'Ana P' }, NOW)).toEqual({});
  });

  it('only accepts Visa and Mastercard', () => {
    // A 16-digit number that passes Luhn but is neither brand.
    expect(validateCard({ ...valid, number: '6011111111111117' }, NOW)).toEqual({
      number: 'Solo aceptamos Visa y Mastercard',
    });
  });
});
