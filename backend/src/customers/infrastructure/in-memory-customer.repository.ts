import { randomUUID } from 'node:crypto';
import { Customer, CustomerRepository } from '../domain/customer';

export class InMemoryCustomerRepository extends CustomerRepository {
  private readonly byEmail = new Map<string, Customer>();

  constructor(private readonly newId: () => string = randomUUID) {
    super();
  }

  upsertByEmail(data: Omit<Customer, 'id'>): Promise<Customer> {
    const email = data.email.toLowerCase();
    const id = this.byEmail.get(email)?.id ?? this.newId();
    const customer: Customer = { ...data, id, email };
    this.byEmail.set(email, customer);
    return Promise.resolve(customer);
  }
}
