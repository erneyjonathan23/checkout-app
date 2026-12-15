import { Product } from '../../domain/product';
import { ProductRepository } from '../../domain/product.repository';
import { SEED_PRODUCTS } from './seed-products';

/**
 * Adapter used until the real database is chosen. Swapping it for another
 * adapter only touches the module, never the domain or the use cases.
 */
export class InMemoryProductRepository extends ProductRepository {
  private readonly products: Map<string, Product>;

  constructor(seed: readonly Product[] = SEED_PRODUCTS) {
    super();
    this.products = new Map(seed.map((product) => [product.id, product]));
  }

  findAll(): Promise<Product[]> {
    return Promise.resolve([...this.products.values()]);
  }

  findById(id: string): Promise<Product | null> {
    return Promise.resolve(this.products.get(id) ?? null);
  }
}
