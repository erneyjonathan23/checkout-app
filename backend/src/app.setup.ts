import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

type Env = Record<string, string | undefined>;

export const DOCS_PATH = 'docs';

/**
 * Everything the HTTP app needs besides the modules, shared by the local
 * server, the cloud handler and the e2e tests.
 */
export const configureApp = (
  app: INestApplication,
  env: Env = process.env,
): void => {
  // Security headers (HSTS, nosniff, frame-ancestors, no X-Powered-By…).
  app.use(helmet());
  // Behind CloudFront / API Gateway: use the client IP for rate limits.
  const server = app.getHttpAdapter().getInstance() as {
    set?: (key: string, value: unknown) => void;
  };
  server.set?.('trust proxy', 1);
  // Only the frontend's own address may call the API from a browser.
  app.enableCors({
    origin: (env.CORS_ORIGIN ?? 'http://localhost:5173').split(','),
    methods: ['GET', 'POST'],
  });

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Checkout API')
      .setDescription(
        'Products, stock, customers, deliveries and card payments. ' +
          'Amounts are in cents of COP.',
      )
      .setVersion('1.0')
      .build(),
  );
  SwaggerModule.setup(DOCS_PATH, app, document);
};
