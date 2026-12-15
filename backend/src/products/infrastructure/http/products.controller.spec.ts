import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ProductsModule } from '../../products.module';
import { SEED_PRODUCTS } from '../persistence/seed-products';
import { ProductsController } from './products.controller';

describe('ProductsController', () => {
  let controller: ProductsController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ProductsModule],
    }).compile();
    controller = moduleRef.get(ProductsController);
  });

  it('lists the products', async () => {
    await expect(controller.findAll()).resolves.toEqual(SEED_PRODUCTS);
  });

  it('returns one product', async () => {
    const [first] = SEED_PRODUCTS;
    await expect(controller.findOne(first.id)).resolves.toEqual(first);
  });

  it('answers 404 when the product does not exist', async () => {
    await expect(
      controller.findOne('00000000-0000-4000-8000-000000000000'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
