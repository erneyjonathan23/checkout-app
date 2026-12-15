import type { ApiResponseSchemaHost } from '@nestjs/swagger';
import { z } from 'zod';

/** OpenAPI schema object, from the public types of @nestjs/swagger. */
export type SchemaObject = ApiResponseSchemaHost['schema'];

/** OpenAPI schema from a zod schema, so docs and validation never differ. */
export const fromZod = (schema: z.ZodType): SchemaObject => {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema) as Record<
    string,
    unknown
  >;
  return json as SchemaObject;
};

const cents = {
  type: 'integer',
  description: 'Cents of COP',
  example: 18990000,
};

export const productSchema: SchemaObject = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string', example: 'Audífonos inalámbricos' },
    description: { type: 'string' },
    priceInCents: cents,
    currency: { type: 'string', enum: ['COP'] },
    stock: { type: 'integer', example: 12 },
    imageUrl: { type: 'string', example: '/images/headphones.svg' },
  },
};

export const feesSchema: SchemaObject = {
  type: 'object',
  properties: {
    baseFeeInCents: { ...cents, example: 300000 },
    deliveryFeeInCents: { ...cents, example: 800000 },
  },
};

export const acceptanceSchema: SchemaObject = {
  type: 'object',
  description: 'Single use: ask again for every payment attempt.',
  properties: {
    acceptanceToken: { type: 'string' },
    termsUrl: { type: 'string', format: 'uri' },
    personalDataAuthToken: { type: 'string' },
    personalDataAuthUrl: { type: 'string', format: 'uri' },
  },
};

export const transactionSchema: SchemaObject = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    reference: { type: 'string' },
    status: {
      type: 'string',
      enum: ['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'],
    },
    productId: { type: 'string', format: 'uuid' },
    quantity: { type: 'integer' },
    amounts: {
      type: 'object',
      properties: {
        productInCents: cents,
        baseFeeInCents: cents,
        deliveryFeeInCents: cents,
        totalInCents: cents,
      },
    },
    currency: { type: 'string', enum: ['COP'] },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
    delivery: {
      type: 'object',
      nullable: true,
      properties: {
        status: { type: 'string', enum: ['PENDING', 'ASSIGNED', 'CANCELLED'] },
        recipientName: { type: 'string' },
        city: { type: 'string' },
      },
    },
  },
};
