import { Module } from '@nestjs/common';
import { CustomerRepository } from '../customers/domain/customer';
import { InMemoryCustomerRepository } from '../customers/infrastructure/in-memory-customer.repository';
import { DeliveryRepository } from '../deliveries/domain/delivery';
import { InMemoryDeliveryRepository } from '../deliveries/infrastructure/in-memory-delivery.repository';
import { ProductRepository } from '../products/domain/product.repository';
import { ProductsModule } from '../products/products.module';
import { CreateTransaction } from './application/create-transaction.use-case';
import { GetAcceptanceTokens } from './application/get-acceptance-tokens.use-case';
import { GetTransaction } from './application/get-transaction.use-case';
import { PaymentGateway } from './application/ports/payment-gateway';
import { TransactionSettler } from './application/transaction-settler';
import { TransactionRepository } from './domain/transaction';
import { feesFromEnv, paymentConfigFromEnv } from './infrastructure/config';
import { TransactionsController } from './infrastructure/http/transactions.controller';
import { HttpPaymentGateway } from './infrastructure/payment/http-payment-gateway';
import { InMemoryTransactionRepository } from './infrastructure/persistence/in-memory-transaction.repository';

/** Composition root of the checkout: ports on the left, adapters on the right. */
@Module({
  imports: [ProductsModule],
  controllers: [TransactionsController],
  providers: [
    { provide: CustomerRepository, useClass: InMemoryCustomerRepository },
    { provide: DeliveryRepository, useClass: InMemoryDeliveryRepository },
    { provide: TransactionRepository, useClass: InMemoryTransactionRepository },
    {
      provide: PaymentGateway,
      useFactory: () =>
        new HttpPaymentGateway(paymentConfigFromEnv(process.env)),
    },
    {
      provide: TransactionSettler,
      useFactory: (
        transactions: TransactionRepository,
        products: ProductRepository,
        deliveries: DeliveryRepository,
      ) => new TransactionSettler(transactions, products, deliveries),
      inject: [TransactionRepository, ProductRepository, DeliveryRepository],
    },
    {
      provide: CreateTransaction,
      useFactory: (
        products: ProductRepository,
        customers: CustomerRepository,
        deliveries: DeliveryRepository,
        transactions: TransactionRepository,
        gateway: PaymentGateway,
        settler: TransactionSettler,
      ) =>
        new CreateTransaction({
          products,
          customers,
          deliveries,
          transactions,
          gateway,
          settler,
          fees: feesFromEnv(process.env),
        }),
      inject: [
        ProductRepository,
        CustomerRepository,
        DeliveryRepository,
        TransactionRepository,
        PaymentGateway,
        TransactionSettler,
      ],
    },
    {
      provide: GetTransaction,
      useFactory: (
        transactions: TransactionRepository,
        deliveries: DeliveryRepository,
        gateway: PaymentGateway,
        settler: TransactionSettler,
      ) => new GetTransaction(transactions, deliveries, gateway, settler),
      inject: [
        TransactionRepository,
        DeliveryRepository,
        PaymentGateway,
        TransactionSettler,
      ],
    },
    {
      provide: GetAcceptanceTokens,
      useFactory: (gateway: PaymentGateway) => new GetAcceptanceTokens(gateway),
      inject: [PaymentGateway],
    },
  ],
})
export class TransactionsModule {}
