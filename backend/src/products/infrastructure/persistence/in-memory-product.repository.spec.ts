import { InMemoryProductRepository } from './in-memory-product.repository';
import { SEED_PRODUCTS } from './seed-products';

describe('InMemoryProductRepository', () => {
  it('starts with the seeded products by default', async () => {
    const repository = new InMemoryProductRepository();
    await expect(repository.findAll()).resolves.toEqual(SEED_PRODUCTS);
  });

  it('finds a product by id or returns null', async () => {
    const repository = new InMemoryProductRepository();
    const [first] = SEED_PRODUCTS;
    await expect(repository.findById(first.id)).resolves.toEqual(first);
    await expect(repository.findById('missing')).resolves.toBeNull();
  });

  it('seeds valid products: unique ids, positive prices and stock', () => {
    const ids = new Set(SEED_PRODUCTS.map((p) => p.id));
    expect(ids.size).toBe(SEED_PRODUCTS.length);
    for (const p of SEED_PRODUCTS) {
      expect(Number.isInteger(p.priceInCents)).toBe(true);
      expect(p.priceInCents).toBeGreaterThan(0);
      expect(p.stock).toBeGreaterThanOrEqual(0);
    }
  });
});
