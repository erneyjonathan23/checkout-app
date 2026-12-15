import { feesFromEnv, paymentConfigFromEnv } from './config';

const ENV = {
  PAYMENT_API_URL: 'https://sandbox.example.com/v1',
  PAYMENT_PUBLIC_KEY: 'pub',
  PAYMENT_PRIVATE_KEY: 'prv',
  PAYMENT_INTEGRITY_SECRET: 'integrity',
};

describe('config', () => {
  it('reads the payment config with a default timeout', () => {
    expect(paymentConfigFromEnv(ENV)).toEqual({
      baseUrl: 'https://sandbox.example.com/v1',
      publicKey: 'pub',
      privateKey: 'prv',
      integritySecret: 'integrity',
      timeoutMs: 10000,
    });
  });

  it('fails at startup when a key is missing', () => {
    expect(() =>
      paymentConfigFromEnv({ ...ENV, PAYMENT_PRIVATE_KEY: '' }),
    ).toThrow('Missing environment variable PAYMENT_PRIVATE_KEY');
  });

  it('reads the fees or uses the defaults', () => {
    expect(feesFromEnv({})).toEqual({
      baseFeeInCents: 300000,
      deliveryFeeInCents: 800000,
    });
    expect(
      feesFromEnv({ BASE_FEE_IN_CENTS: '0', DELIVERY_FEE_IN_CENTS: '500000' }),
    ).toEqual({ baseFeeInCents: 0, deliveryFeeInCents: 500000 });
  });

  it.each(['-1', '1.5', 'abc'])('rejects the fee %s', (value) => {
    expect(() => feesFromEnv({ BASE_FEE_IN_CENTS: value })).toThrow(
      'BASE_FEE_IN_CENTS must be a non-negative integer',
    );
  });
});
