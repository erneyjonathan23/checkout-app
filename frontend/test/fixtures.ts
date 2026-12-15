import type { AcceptanceTokens, Product, Transaction } from '../src/api/types';
import {
  initialCheckoutState,
  type CheckoutState,
} from '../src/store/checkoutSlice';

export const PRODUCT: Product = {
  id: '3f1c2a9e-6b1d-4c3a-9f0e-1a2b3c4d5e01',
  name: 'Audífonos inalámbricos',
  description: 'Con cancelación de ruido.',
  priceInCents: 18990000,
  currency: 'COP',
  stock: 3,
  imageUrl: '/images/headphones.svg',
};

export const SOLD_OUT: Product = {
  ...PRODUCT,
  id: '3f1c2a9e-6b1d-4c3a-9f0e-1a2b3c4d5e02',
  name: 'Reloj inteligente',
  stock: 0,
};

export const FEES = { baseFeeInCents: 300000, deliveryFeeInCents: 800000 };

export const ACCEPTANCE: AcceptanceTokens = {
  acceptanceToken: 'acc',
  termsUrl: 'https://example.com/terms.pdf',
  personalDataAuthToken: 'pda',
  personalDataAuthUrl: 'https://example.com/data.pdf',
};

export const transaction = (
  status: Transaction['status'] = 'PENDING',
): Transaction => ({
  id: 'b7e7a0f4-0000-4000-8000-000000000001',
  reference: 'b7e7a0f4-0000-4000-8000-000000000001',
  status,
  productId: PRODUCT.id,
  quantity: 1,
  amounts: {
    productInCents: 18990000,
    baseFeeInCents: 300000,
    deliveryFeeInCents: 800000,
    totalInCents: 20090000,
  },
  currency: 'COP',
  createdAt: '2026-12-15T11:00:00.000Z',
  updatedAt: '2026-12-15T11:00:00.000Z',
  delivery: null,
});

export const CUSTOMER = {
  fullName: 'Ana Pérez',
  email: 'ana@example.com',
  phoneNumber: '300 123 4567',
};

export const DELIVERY = {
  addressLine: 'Calle 10 # 20-30',
  city: 'Medellín',
  region: 'Antioquia',
};

export const VALID_CARD = {
  number: '4242 4242 4242 4242',
  holder: 'Ana Pérez',
  expiry: '08/29',
  cvc: '123',
};

/** Checkout ready to pay: in the summary with card, fees and terms. */
export const summaryState = (
  overrides: Partial<CheckoutState> = {},
): CheckoutState => ({
  ...initialCheckoutState,
  step: 'summary',
  productId: PRODUCT.id,
  customer: CUSTOMER,
  delivery: DELIVERY,
  fees: FEES,
  card: { token: 'tok_test', brand: 'VISA', lastFour: '4242', holder: 'Ana' },
  acceptance: ACCEPTANCE,
  ...overrides,
});
