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

describe('InMemoryProductRepository stock', () => {
  const [first] = SEED_PRODUCTS;
  const stockOf = async (repository: InMemoryProductRepository) =>
    (await repository.findById(first.id))?.stock;

  it('reserves only when there is enough stock', async () => {
    const repository = new InMemoryProductRepository([{ ...first, stock: 2 }]);
    await expect(repository.reserveStock(first.id, 3)).resolves.toBe(false);
    await expect(repository.reserveStock(first.id, 2)).resolves.toBe(true);
    await expect(repository.reserveStock(first.id, 1)).resolves.toBe(false);
    await expect(repository.reserveStock('missing', 1)).resolves.toBe(false);
    expect(await stockOf(repository)).toBe(0);
  });

  it('gives units back', async () => {
    const repository = new InMemoryProductRepository([{ ...first, stock: 0 }]);
    await repository.releaseStock(first.id, 2);
    await repository.releaseStock('missing', 1);
    expect(await stockOf(repository)).toBe(2);
  });
});
