import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { match } from '../../../shared/domain/result';
import { productSchema } from '../../../shared/infrastructure/openapi';
import { GetProduct } from '../../application/get-product.use-case';
import { ListProducts } from '../../application/list-products.use-case';
import { Product } from '../../domain/product';

/** HTTP adapter: translates requests to use cases and results to responses. */
@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly listProducts: ListProducts,
    private readonly getProduct: GetProduct,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Products with their price and stock' })
  @ApiOkResponse({ schema: { type: 'array', items: productSchema } })
  async findAll(): Promise<Product[]> {
    return match(await this.listProducts.execute(), {
      ok: (products) => products,
      err: (error) => error,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'One product, with its current stock' })
  @ApiOkResponse({ schema: productSchema })
  @ApiResponse({ status: 400, description: 'The id is not a UUID' })
  @ApiResponse({ status: 404, description: 'Unknown product' })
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
