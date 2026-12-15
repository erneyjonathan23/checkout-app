import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { conditionFailed } from '../../../../test/support/dynamodb';
import {
  createDocumentClient,
  databaseConfigFromEnv,
  isConditionFailed,
  tableNames,
} from './database.config';

describe('databaseConfigFromEnv', () => {
  it('uses memory by default', () => {
    expect(databaseConfigFromEnv({})).toEqual({ kind: 'memory' });
  });

  it('reads the DynamoDB settings with defaults', () => {
    expect(databaseConfigFromEnv({ DATABASE: 'dynamodb' })).toEqual({
      kind: 'dynamodb',
      region: 'us-east-1',
      endpoint: undefined,
      tables: tableNames('checkout-'),
    });
    expect(
      databaseConfigFromEnv({
        DATABASE: 'dynamodb',
        AWS_REGION: 'sa-east-1',
        DYNAMODB_ENDPOINT: 'http://localhost:8000',
        DYNAMODB_TABLE_PREFIX: 'test-',
      }),
    ).toMatchObject({
      region: 'sa-east-1',
      endpoint: 'http://localhost:8000',
      tables: { products: 'test-products', deliveries: 'test-deliveries' },
    });
  });

  it('rejects an unknown database', () => {
    expect(() => databaseConfigFromEnv({ DATABASE: 'mysql' })).toThrow(
      'DATABASE must be "memory" or "dynamodb"',
    );
  });
});

describe('database helpers', () => {
  it('builds a document client', () => {
    const client = createDocumentClient({
      kind: 'dynamodb',
      region: 'us-east-1',
      tables: tableNames('x-'),
    });
    expect(client).toBeInstanceOf(DynamoDBDocumentClient);
    client.destroy();
  });

  it('recognizes a failed condition', () => {
    expect(isConditionFailed(conditionFailed())).toBe(true);
    expect(isConditionFailed(new Error('other'))).toBe(false);
    expect(isConditionFailed(null)).toBe(false);
  });
});
