import { z } from 'zod';

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const token = z.string().min(1).max(2000);

/**
 * Body of POST /transactions. Strict: unknown fields are rejected, so a
 * client cannot send card numbers here by mistake. The card travels only as
 * a token created in the browser.
 */
export const createTransactionSchema = z.strictObject({
  productId: z.uuid(),
  quantity: z.number().int().min(1).max(10),
  customer: z.strictObject({
    email: z.email().max(254),
    fullName: text(3, 100),
    phoneNumber: z.string().regex(/^\+?\d{7,15}$/, 'Invalid phone number'),
  }),
  delivery: z.strictObject({
    addressLine: text(5, 200),
    city: text(2, 80),
    region: text(2, 80),
    postalCode: z
      .string()
      .regex(/^\d{6}$/, 'Invalid postal code')
      .optional(),
  }),
  payment: z.strictObject({
    cardToken: z.string().min(1).max(200),
    installments: z.number().int().min(1).max(36),
    acceptanceToken: token,
    personalDataAuthToken: token,
  }),
});
