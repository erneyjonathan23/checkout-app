import type { CheckoutStackProps } from './checkout-stack';

type Env = Record<string, string | undefined>;

const REQUIRED = [
  'API_CODE_PATH',
  'WEB_ASSET_PATH',
  'PAYMENT_API_URL',
  'PAYMENT_PUBLIC_KEY',
  'PAYMENT_PRIVATE_KEY',
  'PAYMENT_INTEGRITY_SECRET',
  'ORIGIN_SECRET',
] as const;

const cents = (env: Env, name: string, fallback: number): number => {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a whole number of cents`);
  }
  return value;
};

/**
 * Stack settings from environment variables (scripts/deploy.sh sets them
 * from backend/.env). Fails before deploying anything if one is missing.
 */
export const stackPropsFromEnv = (
  env: Env,
): Omit<CheckoutStackProps, 'env'> => {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing settings: ${missing.join(', ')}`);
  }
  const value = (name: (typeof REQUIRED)[number]) => env[name] as string;
  if (!value('PAYMENT_API_URL').startsWith('https://')) {
    throw new Error('PAYMENT_API_URL must use https');
  }
  if (value('ORIGIN_SECRET').length < 32) {
    throw new Error('ORIGIN_SECRET must have at least 32 characters');
  }
  const budget = env.MONTHLY_BUDGET_USD
    ? Number(env.MONTHLY_BUDGET_USD)
    : undefined;
  if (budget !== undefined && !(budget > 0)) {
    throw new Error('MONTHLY_BUDGET_USD must be a positive number');
  }

  return {
    apiCodePath: value('API_CODE_PATH'),
    webAssetPath: value('WEB_ASSET_PATH'),
    payment: {
      apiUrl: value('PAYMENT_API_URL'),
      publicKey: value('PAYMENT_PUBLIC_KEY'),
      privateKey: value('PAYMENT_PRIVATE_KEY'),
      integritySecret: value('PAYMENT_INTEGRITY_SECRET'),
      eventsSecret: env.PAYMENT_EVENTS_SECRET || undefined,
    },
    originSecret: value('ORIGIN_SECRET'),
    tablePrefix: env.DYNAMODB_TABLE_PREFIX || undefined,
    fees: {
      baseInCents: cents(env, 'BASE_FEE_IN_CENTS', 300000),
      deliveryInCents: cents(env, 'DELIVERY_FEE_IN_CENTS', 800000),
    },
    alertEmail: env.ALERT_EMAIL || undefined,
    monthlyBudgetUsd: budget,
  };
};
