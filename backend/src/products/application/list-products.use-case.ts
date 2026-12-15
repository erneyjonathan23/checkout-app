import { ok, Result } from '../../shared/domain/result';
import { Product } from '../domain/product';
import { ProductRepository } from '../domain/product.repository';

export class ListProducts {
  constructor(private readonly products: ProductRepository) {}

  async execute(): Promise<Result<Product[], never>> {
    return ok(await this.products.findAll());
  }
}
