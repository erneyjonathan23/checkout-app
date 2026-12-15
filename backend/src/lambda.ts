import serverlessExpress from '@codegenie/serverless-express';
import { NestFactory } from '@nestjs/core';
import type { Handler } from 'aws-lambda';
import type { RequestListener } from 'node:http';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

let cached: Handler | undefined;

const bootstrap = async (): Promise<Handler> => {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
  });
  configureApp(app);
  await app.init();
  return serverlessExpress({
    app: app.getHttpAdapter().getInstance() as RequestListener,
  });
};

/**
 * AWS Lambda entry point. The Nest app is built once per container and
 * reused by the following requests (warm starts).
 */
export const handler: Handler = async (event, context, callback) => {
  cached ??= await bootstrap();
  return cached(event, context, callback);
};
