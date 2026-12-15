export interface Customer {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly phoneNumber: string;
}

export abstract class CustomerRepository {
  /** Creates the customer, or updates the one with the same email. */
  abstract upsertByEmail(data: Omit<Customer, 'id'>): Promise<Customer>;
}
