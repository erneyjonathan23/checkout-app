import {
  CreateTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { Product } from '../../../products/domain/product';
import { DynamoTables, isConditionFailed } from './database.config';

/** Partition key of each table. */
export const TABLE_KEYS: Record<keyof DynamoTables, string> = {
  products: 'id',
  transactions: 'id',
  customers: 'email',
  deliveries: 'transactionId',
};

const alreadyExists = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'name' in error &&
  error.name === 'ResourceInUseException';

/** Creates the tables that are missing (on demand billing). Safe to rerun. */
export const createTables = async (
  client: DynamoDBClient,
  tables: DynamoTables,
  waitSeconds = 60,
): Promise<string[]> => {
  const created: string[] = [];
  for (const [name, key] of Object.entries(TABLE_KEYS)) {
    const tableName = tables[name as keyof DynamoTables];
    try {
      await client.send(
        new CreateTableCommand({
          TableName: tableName,
          BillingMode: 'PAY_PER_REQUEST',
          AttributeDefinitions: [{ AttributeName: key, AttributeType: 'S' }],
          KeySchema: [{ AttributeName: key, KeyType: 'HASH' }],
        }),
      );
      await waitUntilTableExists(
        { client, maxWaitTime: waitSeconds },
        { TableName: tableName },
      );
      created.push(tableName);
    } catch (error) {
      if (!alreadyExists(error)) throw error;
    }
  }
  return created;
};

/**
 * Loads the dummy products. A product that already exists is left alone,
 * so rerunning the seed never resets the stock that was sold.
 */
export const seedProducts = async (
  db: DynamoDBDocumentClient,
  table: string,
  products: readonly Product[],
): Promise<number> => {
  let inserted = 0;
  for (const product of products) {
    try {
      await db.send(
        new PutCommand({
          TableName: table,
          Item: product,
          ConditionExpression: 'attribute_not_exists(id)',
        }),
      );
      inserted += 1;
    } catch (error) {
      if (!isConditionFailed(error)) throw error;
    }
  }
  return inserted;
};
