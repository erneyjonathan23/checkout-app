import { createTransactionSchema } from './create-transaction.schema';

const valid = {
  productId: '3f1c2a9e-6b1d-4c3a-9f0e-1a2b3c4d5e01',
  quantity: 1,
  customer: {
    email: 'ana@example.com',
    fullName: 'Ana Pérez',
    phoneNumber: '+573001234567',
  },
  delivery: {
    addressLine: 'Calle 10 # 20-30',
    city: 'Medellín',
    region: 'Antioquia',
    postalCode: '050021',
  },
  payment: {
    cardToken: 'tok_test',
    installments: 1,
    acceptanceToken: 'acc',
    personalDataAuthToken: 'pda',
  },
};

const fieldsWithErrors = (body: unknown) => {
  const result = createTransactionSchema.safeParse(body);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};

describe('createTransactionSchema', () => {
  it('accepts a valid body', () => {
    expect(fieldsWithErrors(valid)).toEqual([]);
  });

  it('rejects card data sent to the API', () => {
    const body = {
      ...valid,
      payment: { ...valid.payment, cardNumber: '4242424242424242' },
    };
    expect(fieldsWithErrors(body)).toEqual(['payment']);
  });

  it.each([
    ['productId', { productId: 'abc' }],
    ['quantity', { quantity: 0 }],
    ['quantity', { quantity: 1.5 }],
    ['customer.email', { customer: { ...valid.customer, email: 'nope' } }],
    [
      'customer.phoneNumber',
      { customer: { ...valid.customer, phoneNumber: '12' } },
    ],
    [
      'delivery.postalCode',
      { delivery: { ...valid.delivery, postalCode: '12' } },
    ],
    [
      'payment.installments',
      { payment: { ...valid.payment, installments: 37 } },
    ],
  ])('rejects an invalid %s', (field, change) => {
    expect(fieldsWithErrors({ ...valid, ...change })).toEqual([field]);
  });
});
