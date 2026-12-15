import { fromNullable, Result } from '../../shared/domain/result';
import { Product, ProductNotFound, productNotFound } from '../domain/product';
import { ProductRepository } from '../domain/product.repository';

export class GetProduct {
  constructor(private readonly products: ProductRepository) {}

  async execute(id: string): Promise<Result<Product, ProductNotFound>> {
    const product = await this.products.findById(id);
    return fromNullable(product, () => productNotFound(id));
  }
}
