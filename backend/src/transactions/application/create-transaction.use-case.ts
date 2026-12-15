import { randomUUID } from 'node:crypto';
import { CustomerRepository } from '../../customers/domain/customer';
import { DeliveryRepository } from '../../deliveries/domain/delivery';
import { Product, productNotFound } from '../../products/domain/product';
import { ProductRepository } from '../../products/domain/product.repository';
import {
  andThenAsync,
  err,
  fromNullable,
  ok,
  Result,
} from '../../shared/domain/result';
import {
  calculateAmounts,
  Fees,
  Transaction,
  TransactionRepository,
} from '../domain/transaction';
import { CheckoutError, outOfStock } from '../domain/transaction-errors';
import { PaymentGateway } from './ports/payment-gateway';
import { TransactionSettler } from './transaction-settler';

export interface CreateTransactionInput {
  readonly productId: string;
  readonly quantity: number;
  readonly customer: {
    readonly email: string;
    readonly fullName: string;
    readonly phoneNumber: string;
  };
  readonly delivery: {
    readonly addressLine: string;
    readonly city: string;
    readonly region: string;
    readonly postalCode?: string;
  };
  readonly payment: {
    readonly cardToken: string;
    readonly installments: number;
    readonly acceptanceToken: string;
    readonly personalDataAuthToken: string;
  };
}

export interface CreateTransactionDeps {
  readonly products: ProductRepository;
  readonly customers: CustomerRepository;
  readonly deliveries: DeliveryRepository;
  readonly transactions: TransactionRepository;
  readonly gateway: PaymentGateway;
  readonly settler: TransactionSettler;
  readonly fees: Fees;
  readonly newId?: () => string;
  readonly now?: () => Date;
}

/**
 * Railway: find the product → reserve the stock → save the PENDING
 * transaction → charge the card. Any failure leaves the track early.
 */
export class CreateTransaction {
  private readonly newId: () => string;
  private readonly now: () => Date;

  constructor(private readonly deps: CreateTransactionDeps) {
    this.newId = deps.newId ?? randomUUID;
    this.now = deps.now ?? (() => new Date());
  }

  async execute(
    input: CreateTransactionInput,
  ): Promise<Result<Transaction, CheckoutError>> {
    const product = fromNullable(
      await this.deps.products.findById(input.productId),
      () => productNotFound(input.productId),
    );
    const reserved = andThenAsync(product, (p) =>
      this.reserveStock(p, input.quantity),
    );
    const pending = andThenAsync(reserved, (p) => this.register(p, input));
    return andThenAsync(pending, (transaction) =>
      this.charge(transaction, input),
    );
  }

  private async reserveStock(
    product: Product,
    quantity: number,
  ): Promise<Result<Product, CheckoutError>> {
    const reserved = await this.deps.products.reserveStock(
      product.id,
      quantity,
    );
    return reserved ? ok(product) : err(outOfStock(product.id, quantity));
  }

  private async register(
    product: Product,
    input: CreateTransactionInput,
  ): Promise<Result<Transaction, CheckoutError>> {
    const customer = await this.deps.customers.upsertByEmail(input.customer);
    const timestamp = this.now().toISOString();
    const id = this.newId();
    const transaction: Transaction = {
      id,
      reference: id,
      productId: product.id,
      customerId: customer.id,
      quantity: input.quantity,
      amounts: calculateAmounts(
        product.priceInCents,
        input.quantity,
        this.deps.fees,
      ),
      currency: 'COP',
      status: 'PENDING',
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await this.deps.transactions.save(transaction);
    await this.deps.deliveries.save({
      id: this.newId(),
      transactionId: id,
      productId: product.id,
      customerId: customer.id,
      recipientName: input.customer.fullName,
      phoneNumber: input.customer.phoneNumber,
      address: { ...input.delivery, country: 'CO' },
      status: 'PENDING',
    });
    return ok(transaction);
  }

  /**
   * A rejected charge is not an error of this API: the transaction ends in
   * ERROR (stock given back) and the customer sees it on the result screen.
   */
  private async charge(
    transaction: Transaction,
    input: CreateTransactionInput,
  ): Promise<Result<Transaction, CheckoutError>> {
    const payment = await this.deps.gateway.createCardPayment({
      reference: transaction.reference,
      amountInCents: transaction.amounts.totalInCents,
      currency: transaction.currency,
      customerEmail: input.customer.email,
      customerFullName: input.customer.fullName,
      customerPhoneNumber: input.customer.phoneNumber,
      cardToken: input.payment.cardToken,
      installments: input.payment.installments,
      acceptanceToken: input.payment.acceptanceToken,
      personalDataAuthToken: input.payment.personalDataAuthToken,
    });
    const settled = payment.ok
      ? await this.deps.settler.settle(
          transaction,
          payment.value.status,
          payment.value.id,
        )
      : await this.deps.settler.settle(transaction, 'ERROR');
    return ok(settled);
  }
}
