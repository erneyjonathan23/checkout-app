import { stackPropsFromEnv } from '../lib/config';

const valid = {
  API_CODE_PATH: '/build/api',
  WEB_ASSET_PATH: '/build/web',
  PAYMENT_API_URL: 'https://payments.example.com/v1',
  PAYMENT_PUBLIC_KEY: 'pub',
  PAYMENT_PRIVATE_KEY: 'prv',
  PAYMENT_INTEGRITY_SECRET: 'integrity',
  ORIGIN_SECRET: 'a'.repeat(32),
};

describe('stackPropsFromEnv', () => {
  it('builds the stack settings with defaults', () => {
    expect(stackPropsFromEnv(valid)).toEqual({
      apiCodePath: '/build/api',
      webAssetPath: '/build/web',
      payment: {
        apiUrl: 'https://payments.example.com/v1',
        publicKey: 'pub',
        privateKey: 'prv',
        integritySecret: 'integrity',
        eventsSecret: undefined,
      },
      originSecret: 'a'.repeat(32),
      tablePrefix: undefined,
      fees: { baseInCents: 300000, deliveryInCents: 800000 },
      alertEmail: undefined,
      monthlyBudgetUsd: undefined,
    });
  });

  it('reads the optional settings', () => {
    const props = stackPropsFromEnv({
      ...valid,
      DYNAMODB_TABLE_PREFIX: 'shop-',
      BASE_FEE_IN_CENTS: '100',
      DELIVERY_FEE_IN_CENTS: '0',
      ALERT_EMAIL: 'alerts@example.com',
      MONTHLY_BUDGET_USD: '3',
      PAYMENT_EVENTS_SECRET: 'events',
    });
    expect(props).toMatchObject({
      tablePrefix: 'shop-',
      fees: { baseInCents: 100, deliveryInCents: 0 },
      alertEmail: 'alerts@example.com',
      monthlyBudgetUsd: 3,
      payment: expect.objectContaining({ eventsSecret: 'events' }),
    });
  });

  it('lists every missing setting', () => {
    expect(() =>
      stackPropsFromEnv({
        ...valid,
        PAYMENT_PRIVATE_KEY: '',
        ORIGIN_SECRET: undefined,
      }),
    ).toThrow('Missing settings: PAYMENT_PRIVATE_KEY, ORIGIN_SECRET');
  });

  it.each([
    [{ PAYMENT_API_URL: 'http://payments.example.com' }, 'must use https'],
    [{ ORIGIN_SECRET: 'short' }, 'at least 32 characters'],
    [{ BASE_FEE_IN_CENTS: '12.5' }, 'whole number of cents'],
    [{ DELIVERY_FEE_IN_CENTS: '-1' }, 'whole number of cents'],
    [{ MONTHLY_BUDGET_USD: '0' }, 'positive number'],
  ])('rejects %p', (override, message) => {
    expect(() => stackPropsFromEnv({ ...valid, ...override })).toThrow(message);
  });
});
