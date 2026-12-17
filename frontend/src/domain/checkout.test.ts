import {
  hasErrors,
  summarize,
  validateCustomer,
  validateDelivery,
} from './checkout';
import { formatCop } from './money';

describe('validateCustomer', () => {
  it('accepts valid data, with spaces in the phone', () => {
    expect(
      validateCustomer({
        fullName: 'Ana Pérez',
        email: 'ana@example.com',
        phoneNumber: '+57 300 123 4567',
      }),
    ).toEqual({});
  });

  it('reports invalid fields', () => {
    const errors = validateCustomer({
      fullName: 'A',
      email: 'ana@',
      phoneNumber: '12',
    });
    expect(Object.keys(errors)).toEqual(['fullName', 'email', 'phoneNumber']);
    expect(hasErrors(errors)).toBe(true);
    expect(hasErrors({})).toBe(false);
  });
});

describe('validateDelivery', () => {
  it('accepts a full address and rejects a short one', () => {
    expect(
      validateDelivery({
        addressLine: 'Calle 10 # 20-30',
        city: 'Cali',
        region: 'Valle',
      }),
    ).toEqual({});
    expect(
      Object.keys(validateDelivery({ addressLine: 'x', city: '', region: 'A' })),
    ).toEqual(['addressLine', 'city', 'region']);
  });

  it('uses the same maximum lengths as the API', () => {
    const long = 'a'.repeat(81);
    expect(
      Object.keys(
        validateDelivery({ addressLine: 'Calle 10', city: long, region: long }),
      ),
    ).toEqual(['city', 'region']);
    expect(
      validateCustomer({
        fullName: 'Ana Pérez',
        email: `${'a'.repeat(250)}@x.co`,
        phoneNumber: '3001234567',
      }),
    ).toEqual({ email: 'Revisa el correo' });
  });
});

describe('summarize and formatCop', () => {
  it('adds the product, base fee and delivery', () => {
    expect(
      summarize(1000000, 2, { baseFeeInCents: 300000, deliveryFeeInCents: 800000 }),
    ).toEqual({
      productInCents: 2000000,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 800000,
      totalInCents: 3100000,
    });
  });

  it('formats cents as Colombian pesos', () => {
    expect(formatCop(3100000).replace(/\s/g, ' ')).toBe('$ 31.000');
  });
});
