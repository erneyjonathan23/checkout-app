import { Module } from '@nestjs/common';
import { GetProduct } from './application/get-product.use-case';
import { ListProducts } from './application/list-products.use-case';
import { ProductRepository } from './domain/product.repository';
import { ProductsController } from './infrastructure/http/products.controller';
import { DynamoProductRepository } from './infrastructure/persistence/dynamodb-product.repository';
import { InMemoryProductRepository } from './infrastructure/persistence/in-memory-product.repository';
import {
  DatabaseModule,
  repositoryProvider,
} from '../shared/infrastructure/database/database.module';

/**
 * Composition root for products. Use cases are plain classes (no Nest
 * decorators), so they are built here with factories.
 */
@Module({
  imports: [DatabaseModule],
  controllers: [ProductsController],
  providers: [
    repositoryProvider(ProductRepository, {
      memory: () => new InMemoryProductRepository(),
      dynamodb: (client, tables) =>
        new DynamoProductRepository(client, tables.products),
    }),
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
