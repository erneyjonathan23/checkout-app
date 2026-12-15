import { err, ok } from '../../shared/domain/result';
import { Product, productNotFound } from '../domain/product';
import { InMemoryProductRepository } from '../infrastructure/persistence/in-memory-product.repository';
import { GetProduct } from './get-product.use-case';
import { ListProducts } from './list-products.use-case';

const product: Product = {
  id: 'b7e7a0f4-0000-4000-8000-000000000001',
  name: 'Test product',
  description: 'A product for tests',
  priceInCents: 1000000,
  currency: 'COP',
  stock: 3,
  imageUrl: '/images/test.webp',
};

describe('product use cases', () => {
  const repository = new InMemoryProductRepository([product]);

  it('ListProducts returns every product', async () => {
    await expect(new ListProducts(repository).execute()).resolves.toEqual(
      ok([product]),
    );
  });

  it('GetProduct returns the product when it exists', async () => {
    await expect(
      new GetProduct(repository).execute(product.id),
    ).resolves.toEqual(ok(product));
  });

  it('GetProduct fails with PRODUCT_NOT_FOUND for an unknown id', async () => {
    await expect(
      new GetProduct(repository).execute('missing'),
    ).resolves.toEqual(err(productNotFound('missing')));
  });
});
