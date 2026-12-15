import { randomUUID } from 'node:crypto';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { Customer, CustomerRepository } from '../domain/customer';

/** Table key: email (lowercase), so one customer per email. */
export class DynamoCustomerRepository extends CustomerRepository {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
    private readonly newId: () => string = randomUUID,
  ) {
    super();
  }

  async upsertByEmail(data: Omit<Customer, 'id'>): Promise<Customer> {
    const { Attributes } = await this.db.send(
      new UpdateCommand({
        TableName: this.table,
        Key: { email: data.email.toLowerCase() },
        // Keeps the id of an existing customer; creates one otherwise.
        UpdateExpression:
          'SET fullName = :fullName, phoneNumber = :phoneNumber, id = if_not_exists(id, :id)',
        ExpressionAttributeValues: {
          ':fullName': data.fullName,
          ':phoneNumber': data.phoneNumber,
          ':id': this.newId(),
        },
        ReturnValues: 'ALL_NEW',
      }),
    );
    return Attributes as Customer;
  }
}
