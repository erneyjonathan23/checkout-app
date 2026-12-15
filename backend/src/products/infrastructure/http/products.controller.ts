import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { match } from '../../../shared/domain/result';
import { GetProduct } from '../../application/get-product.use-case';
import { ListProducts } from '../../application/list-products.use-case';
import { Product } from '../../domain/product';

/** HTTP adapter: translates requests to use cases and results to responses. */
@Controller('products')
export class ProductsController {
  constructor(
    private readonly listProducts: ListProducts,
    private readonly getProduct: GetProduct,
  ) {}

  @Get()
  async findAll(): Promise<Product[]> {
    return match(await this.listProducts.execute(), {
      ok: (products) => products,
      err: (error) => error,
    });
  }

  @Get(':id')
  async findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<Product> {
    return match(await this.getProduct.execute(id), {
      ok: (product) => product,
      err: (error) => {
        throw new NotFoundException(`Product ${error.productId} not found`);
      },
    });
  }
}
