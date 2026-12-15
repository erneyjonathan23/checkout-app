import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export interface DynamoTables {
  readonly products: string;
  readonly transactions: string;
  readonly customers: string;
  readonly deliveries: string;
}

export type DatabaseConfig =
  | { readonly kind: 'memory' }
  | {
      readonly kind: 'dynamodb';
      readonly region: string;
      /** Only for DynamoDB Local; empty in AWS. */
      readonly endpoint?: string;
      readonly tables: DynamoTables;
    };

type Env = Record<string, string | undefined>;

export const tableNames = (prefix: string): DynamoTables => ({
  products: `${prefix}products`,
  transactions: `${prefix}transactions`,
  customers: `${prefix}customers`,
  deliveries: `${prefix}deliveries`,
});

/** DATABASE=memory (default, for local work) or DATABASE=dynamodb. */
export const databaseConfigFromEnv = (env: Env): DatabaseConfig => {
  const kind = env.DATABASE || 'memory';
  if (kind === 'memory') return { kind };
  if (kind !== 'dynamodb') {
    throw new Error('DATABASE must be "memory" or "dynamodb"');
  }
  return {
    kind,
    region: env.AWS_REGION || 'us-east-1',
    endpoint: env.DYNAMODB_ENDPOINT || undefined,
    tables: tableNames(env.DYNAMODB_TABLE_PREFIX || 'checkout-'),
  };
};

type DynamoConfig = Extract<DatabaseConfig, { kind: 'dynamodb' }>;

export const createDynamoClient = (config: DynamoConfig): DynamoDBClient =>
  new DynamoDBClient({ region: config.region, endpoint: config.endpoint });

export const createDocumentClient = (
  config: DynamoConfig,
  client: DynamoDBClient = createDynamoClient(config),
): DynamoDBDocumentClient =>
  DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });

/** DynamoDB answers a failed ConditionExpression with this error. */
export const isConditionFailed = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'name' in error &&
  error.name === 'ConditionalCheckFailedException';
