import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { Module } from '@nestjs/common';
import {
  createDocumentClient,
  DatabaseConfig,
  databaseConfigFromEnv,
  DynamoTables,
} from './database.config';

export const DATABASE_CONFIG = Symbol('DATABASE_CONFIG');
export const DYNAMO_CLIENT = Symbol('DYNAMO_CLIENT');

/**
 * Provides a repository adapter for a port: in memory or DynamoDB,
 * depending on DATABASE. Modules use this instead of choosing themselves.
 */
export const repositoryProvider = <T>(
  port: abstract new (...args: never[]) => T,
  adapters: {
    memory: () => T;
    dynamodb: (client: DynamoDBDocumentClient, tables: DynamoTables) => T;
  },
) => ({
  provide: port,
  useFactory: (
    config: DatabaseConfig,
    client: DynamoDBDocumentClient | null,
  ): T =>
    config.kind === 'dynamodb' && client
      ? adapters.dynamodb(client, config.tables)
      : adapters.memory(),
  inject: [DATABASE_CONFIG, DYNAMO_CLIENT],
});

@Module({
  providers: [
    {
      provide: DATABASE_CONFIG,
      useFactory: () => databaseConfigFromEnv(process.env),
    },
    {
      provide: DYNAMO_CLIENT,
      useFactory: (config: DatabaseConfig) =>
        config.kind === 'dynamodb' ? createDocumentClient(config) : null,
      inject: [DATABASE_CONFIG],
    },
  ],
  exports: [DATABASE_CONFIG, DYNAMO_CLIENT],
})
export class DatabaseModule {}
