import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ProductsModule } from './products/products.module';
import { ClientIpThrottlerGuard } from './shared/infrastructure/http/client-ip.throttler.guard';
import { TransactionsModule } from './transactions/transactions.module';

@Module({
  imports: [
    // Rate limit per client IP: 100 requests a minute by default.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
    ProductsModule,
    TransactionsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ClientIpThrottlerGuard }],
})
export class AppModule {}
