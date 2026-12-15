import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  ResourceInUseException,
} from '@aws-sdk/client-dynamodb';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import {
  conditionFailed,
  documentClient,
} from '../../../../test/support/dynamodb';
import { SEED_PRODUCTS } from '../../../products/infrastructure/persistence/seed-products';
import { tableNames } from './database.config';
import { createTables, seedProducts } from './setup-dynamodb';

describe('createTables', () => {
  const client = new DynamoDBClient({ region: 'us-east-1' });
  const ddb = mockClient(client);
  const tables = tableNames('t-');

  beforeEach(() => {
    ddb.reset();
    ddb.on(DescribeTableCommand).resolves({ Table: { TableStatus: 'ACTIVE' } });
  });

  it('creates the four tables with their keys', async () => {
    ddb.on(CreateTableCommand).resolves({});

    await expect(createTables(client, tables)).resolves.toEqual([
      't-products',
      't-transactions',
      't-customers',
      't-deliveries',
    ]);
    const inputs = ddb
      .commandCalls(CreateTableCommand)
      .map((c) => c.args[0].input);
    expect(inputs[2]).toMatchObject({
      TableName: 't-customers',
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: [{ AttributeName: 'email', KeyType: 'HASH' }],
    });
    expect(inputs[3].KeySchema).toEqual([
      { AttributeName: 'transactionId', KeyType: 'HASH' },
    ]);
  });

  it('skips the tables that already exist', async () => {
    ddb
      .on(CreateTableCommand)
      .rejects(
        new ResourceInUseException({ message: 'exists', $metadata: {} }),
      );
    await expect(createTables(client, tables)).resolves.toEqual([]);
  });

  it('lets other errors through', async () => {
    ddb.on(CreateTableCommand).rejects(new Error('AccessDenied'));
    await expect(createTables(client, tables)).rejects.toThrow('AccessDenied');
  });
});

describe('seedProducts', () => {
  const client = documentClient();
  const db = mockClient(client);

  beforeEach(() => db.reset());

  it('inserts only the products that are missing', async () => {
    db.on(PutCommand)
      .resolvesOnce({})
      .rejectsOnce(conditionFailed())
      .resolvesOnce({});

    await expect(seedProducts(client, 'p', SEED_PRODUCTS)).resolves.toBe(2);
    expect(db.commandCalls(PutCommand)[0].args[0].input).toMatchObject({
      TableName: 'p',
      ConditionExpression: 'attribute_not_exists(id)',
    });
  });

  it('lets other errors through', async () => {
    db.on(PutCommand).rejects(new Error('AccessDenied'));
    await expect(seedProducts(client, 'p', SEED_PRODUCTS)).rejects.toThrow(
      'AccessDenied',
    );
  });
});
