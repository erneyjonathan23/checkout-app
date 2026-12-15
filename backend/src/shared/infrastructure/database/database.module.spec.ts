import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { Test } from '@nestjs/testing';
import { tableNames } from './database.config';
import {
  DATABASE_CONFIG,
  DatabaseModule,
  DYNAMO_CLIENT,
  repositoryProvider,
} from './database.module';

abstract class Port {
  abstract name: string;
}

describe('repositoryProvider', () => {
  const provider = repositoryProvider(Port, {
    memory: () => ({ name: 'memory' }),
    dynamodb: (_client, tables) => ({ name: tables.products }),
  });

  it('uses memory unless DynamoDB is configured', () => {
    expect(provider.useFactory({ kind: 'memory' }, null).name).toBe('memory');
  });

  it('uses DynamoDB with its tables', () => {
    const config = {
      kind: 'dynamodb' as const,
      region: 'us-east-1',
      tables: tableNames('p-'),
    };
    const client = {} as DynamoDBDocumentClient;
    expect(provider.useFactory(config, client).name).toBe('p-products');
  });
});

describe('DatabaseModule', () => {
  const original = process.env.DATABASE;
  afterEach(() => {
    process.env.DATABASE = original;
  });

  it('creates no client for memory', async () => {
    process.env.DATABASE = 'memory';
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule],
    }).compile();
    expect(moduleRef.get(DYNAMO_CLIENT)).toBeNull();
  });

  it('creates a DynamoDB client when configured', async () => {
    process.env.DATABASE = 'dynamodb';
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule],
    }).compile();
    expect(moduleRef.get(DATABASE_CONFIG)).toMatchObject({ kind: 'dynamodb' });
    const client = moduleRef.get<DynamoDBDocumentClient>(DYNAMO_CLIENT);
    expect(client).toBeInstanceOf(DynamoDBDocumentClient);
    client.destroy();
  });
});
