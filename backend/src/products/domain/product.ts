/** Amounts are stored in cents of COP to avoid floating point errors. */
export interface Product {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly priceInCents: number;
  readonly currency: 'COP';
  readonly stock: number;
  readonly imageUrl: string;
}

export interface ProductNotFound {
  readonly type: 'PRODUCT_NOT_FOUND';
  readonly productId: string;
}

export const productNotFound = (productId: string): ProductNotFound => ({
  type: 'PRODUCT_NOT_FOUND',
  productId,
});
