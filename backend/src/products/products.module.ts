import { Module } from '@nestjs/common';
import { GetProduct } from './application/get-product.use-case';
import { ListProducts } from './application/list-products.use-case';
import { ProductRepository } from './domain/product.repository';
import { ProductsController } from './infrastructure/http/products.controller';
import { InMemoryProductRepository } from './infrastructure/persistence/in-memory-product.repository';

/**
 * Composition root for products. Use cases are plain classes (no Nest
 * decorators), so they are built here with factories.
 */
@Module({
  controllers: [ProductsController],
  providers: [
    { provide: ProductRepository, useClass: InMemoryProductRepository },
    {
      provide: ListProducts,
      useFactory: (products: ProductRepository) => new ListProducts(products),
      inject: [ProductRepository],
    },
    {
      provide: GetProduct,
      useFactory: (products: ProductRepository) => new GetProduct(products),
      inject: [ProductRepository],
    },
  ],
  exports: [ProductRepository],
})
export class ProductsModule {}
