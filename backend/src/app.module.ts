import { Module } from '@nestjs/common';
import { ProductsModule } from './products/products.module';
import { TransactionsModule } from './transactions/transactions.module';

@Module({
  imports: [ProductsModule, TransactionsModule],
})
export class AppModule {}
