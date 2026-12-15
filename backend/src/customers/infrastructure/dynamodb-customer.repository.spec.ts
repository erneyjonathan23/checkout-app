import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { documentClient } from '../../../test/support/dynamodb';
import { DynamoCustomerRepository } from './dynamodb-customer.repository';

describe('DynamoCustomerRepository', () => {
  const client = documentClient();
  const db = mockClient(client);

  beforeEach(() => db.reset());

  it('upserts by lowercase email, keeping an existing id', async () => {
    const customer = {
      id: 'c-old',
      email: 'ana@example.com',
      fullName: 'Ana',
      phoneNumber: '3001234567',
    };
    db.on(UpdateCommand).resolves({ Attributes: customer });
    const repository = new DynamoCustomerRepository(
      client,
      'customers',
      () => 'c-new',
    );

    await expect(
      repository.upsertByEmail({
        email: 'Ana@Example.com',
        fullName: 'Ana',
        phoneNumber: '3001234567',
      }),
    ).resolves.toEqual(customer);
    expect(db.commandCalls(UpdateCommand)[0].args[0].input).toMatchObject({
      TableName: 'customers',
      Key: { email: 'ana@example.com' },
      UpdateExpression: expect.stringContaining('id = if_not_exists(id, :id)'),
      ExpressionAttributeValues: { ':id': 'c-new' },
      ReturnValues: 'ALL_NEW',
    });
  });

  it('creates random ids by default', async () => {
    db.on(UpdateCommand).resolves({ Attributes: {} });
    await new DynamoCustomerRepository(client, 'customers').upsertByEmail({
      email: 'a@b.co',
      fullName: 'Ana',
      phoneNumber: '3001234567',
    });
    const values = db.commandCalls(UpdateCommand)[0].args[0].input
      .ExpressionAttributeValues as Record<string, string>;
    expect(values[':id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
