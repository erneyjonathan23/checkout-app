import { Module } from '@nestjs/common';
import { CustomerRepository } from '../customers/domain/customer';
import { DynamoCustomerRepository } from '../customers/infrastructure/dynamodb-customer.repository';
import { InMemoryCustomerRepository } from '../customers/infrastructure/in-memory-customer.repository';
import { DeliveryRepository } from '../deliveries/domain/delivery';
import { DynamoDeliveryRepository } from '../deliveries/infrastructure/dynamodb-delivery.repository';
import { InMemoryDeliveryRepository } from '../deliveries/infrastructure/in-memory-delivery.repository';
import { ProductRepository } from '../products/domain/product.repository';
import { ProductsModule } from '../products/products.module';
import {
  DatabaseModule,
  repositoryProvider,
} from '../shared/infrastructure/database/database.module';
import { CreateTransaction } from './application/create-transaction.use-case';
import { GetAcceptanceTokens } from './application/get-acceptance-tokens.use-case';
import { GetTransaction } from './application/get-transaction.use-case';
import { HandlePaymentEvent } from './application/handle-payment-event.use-case';
import { PaymentEventVerifier } from './application/ports/payment-event-verifier';
import { PaymentGateway } from './application/ports/payment-gateway';
import { TransactionSettler } from './application/transaction-settler';
import { Fees, TransactionRepository } from './domain/transaction';
import {
  feesFromEnv,
  paymentConfigFromEnv,
  paymentEventsSecretFromEnv,
} from './infrastructure/config';
import { PaymentEventsController } from './infrastructure/http/payment-events.controller';
import {
  FEES,
  TransactionsController,
} from './infrastructure/http/transactions.controller';
import { HttpPaymentGateway } from './infrastructure/payment/http-payment-gateway';
import { SignedPaymentEventVerifier } from './infrastructure/payment/signed-payment-event.verifier';
import { DynamoTransactionRepository } from './infrastructure/persistence/dynamodb-transaction.repository';
import { InMemoryTransactionRepository } from './infrastructure/persistence/in-memory-transaction.repository';

/** Composition root of the checkout: ports on the left, adapters on the right. */
@Module({
  imports: [DatabaseModule, ProductsModule],
  controllers: [TransactionsController, PaymentEventsController],
  providers: [
    repositoryProvider(CustomerRepository, {
      memory: () => new InMemoryCustomerRepository(),
      dynamodb: (client, tables) =>
        new DynamoCustomerRepository(client, tables.customers),
    }),
    repositoryProvider(DeliveryRepository, {
      memory: () => new InMemoryDeliveryRepository(),
      dynamodb: (client, tables) =>
        new DynamoDeliveryRepository(client, tables.deliveries),
    }),
    repositoryProvider(TransactionRepository, {
      memory: () => new InMemoryTransactionRepository(),
      dynamodb: (client, tables) =>
        new DynamoTransactionRepository(client, tables.transactions),
    }),
    { provide: FEES, useFactory: () => feesFromEnv(process.env) },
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
        fees: Fees,
      ) =>
        new CreateTransaction({
          products,
          customers,
          deliveries,
          transactions,
          gateway,
          settler,
          fees,
        }),
      inject: [
        ProductRepository,
        CustomerRepository,
        DeliveryRepository,
        TransactionRepository,
        PaymentGateway,
        TransactionSettler,
        FEES,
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
      provide: PaymentEventVerifier,
      useFactory: () =>
        new SignedPaymentEventVerifier(paymentEventsSecretFromEnv(process.env)),
    },
    {
      provide: HandlePaymentEvent,
      useFactory: (
        verifier: PaymentEventVerifier,
        transactions: TransactionRepository,
        settler: TransactionSettler,
      ) => new HandlePaymentEvent(verifier, transactions, settler),
      inject: [PaymentEventVerifier, TransactionRepository, TransactionSettler],
    },
    {
      provide: GetAcceptanceTokens,
      useFactory: (gateway: PaymentGateway) => new GetAcceptanceTokens(gateway),
      inject: [PaymentGateway],
    },
  ],
})
export class TransactionsModule {}
