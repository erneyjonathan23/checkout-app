import { Fees } from '../domain/transaction';
import { PaymentGatewayConfig } from './payment/http-payment-gateway';

type Env = Record<string, string | undefined>;

const required = (env: Env, name: string): string => {
  const value = env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
};

const nonNegativeInteger = (
  env: Env,
  name: string,
  fallback: number,
): number => {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer`);
  }
  return value;
};

/** Fails at startup if a key is missing, instead of on the first payment. */
export const paymentConfigFromEnv = (env: Env): PaymentGatewayConfig => ({
  baseUrl: required(env, 'PAYMENT_API_URL'),
  publicKey: required(env, 'PAYMENT_PUBLIC_KEY'),
  privateKey: required(env, 'PAYMENT_PRIVATE_KEY'),
  integritySecret: required(env, 'PAYMENT_INTEGRITY_SECRET'),
  timeoutMs: nonNegativeInteger(env, 'PAYMENT_TIMEOUT_MS', 10000),
});

/** Defaults: 3.000 COP base fee and 8.000 COP delivery, in cents. */
export const feesFromEnv = (env: Env): Fees => ({
  baseFeeInCents: nonNegativeInteger(env, 'BASE_FEE_IN_CENTS', 300000),
  deliveryFeeInCents: nonNegativeInteger(env, 'DELIVERY_FEE_IN_CENTS', 800000),
});

/** Secret that signs the provider's webhook events (optional locally). */
export const paymentEventsSecretFromEnv = (env: Env): string | undefined =>
  env.PAYMENT_EVENTS_SECRET || undefined;
