import {
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  type StackProps,
} from 'aws-cdk-lib';
import { HttpApi } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { CfnBudget } from 'aws-cdk-lib/aws-budgets';
import {
  AllowedMethods,
  CachePolicy,
  Distribution,
  HeadersFrameOption,
  HeadersReferrerPolicy,
  HttpVersion,
  OriginProtocolPolicy,
  OriginRequestHeaderBehavior,
  OriginRequestPolicy,
  OriginRequestQueryStringBehavior,
  PriceClass,
  ResponseHeadersPolicy,
  ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { HttpOrigin, S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import {
  Architecture,
  Code,
  Function as LambdaFunction,
  Runtime,
} from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import {
  BlockPublicAccess,
  Bucket,
  BucketEncryption,
} from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, Source } from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';

export interface PaymentSettings {
  /** Base URL of the payment provider's API, e.g. https://…/v1 */
  readonly apiUrl: string;
  readonly publicKey: string;
  readonly privateKey: string;
  readonly integritySecret: string;
  /** Signs the webhook events; without it the API refuses every event. */
  readonly eventsSecret?: string;
}

export interface CheckoutStackProps extends StackProps {
  /** Folder with the built API (dist/) and its production node_modules. */
  readonly apiCodePath: string;
  /** Folder with the built frontend (Vite's dist/). */
  readonly webAssetPath: string;
  readonly payment: PaymentSettings;
  /** Secret CloudFront adds to every API request; the API refuses the rest. */
  readonly originSecret: string;
  readonly tablePrefix?: string;
  readonly fees?: { baseInCents: number; deliveryInCents: number };
  /** If given, a monthly AWS budget mails this address before it runs out. */
  readonly alertEmail?: string;
  readonly monthlyBudgetUsd?: number;
}

/** Path where CloudFront sends requests to the API (same domain as the site). */
export const API_PATH = 'api';

/**
 * The whole checkout on one domain:
 * CloudFront ─┬─ /*     → S3 (the React app)
 *             └─ /api/* → HTTP API → Lambda (Nest) → DynamoDB
 */
export class CheckoutStack extends Stack {
  constructor(scope: Construct, id: string, props: CheckoutStackProps) {
    super(scope, id, props);

    const prefix = props.tablePrefix ?? 'checkout-';
    const fees = props.fees ?? { baseInCents: 300000, deliveryInCents: 800000 };

    // ── Data: one on-demand table per entity (pay per request, no idle cost).
    const table = (name: string, key: string) =>
      new Table(this, `${name}Table`, {
        tableName: `${prefix}${name.toLowerCase()}`,
        partitionKey: { name: key, type: AttributeType.STRING },
        billingMode: BillingMode.PAY_PER_REQUEST,
        removalPolicy: RemovalPolicy.DESTROY,
      });
    // Least privilege: only the calls each repository makes, never deletes.
    const tables = [
      {
        table: table('Products', 'id'),
        actions: ['GetItem', 'Scan', 'UpdateItem'],
      },
      {
        table: table('Transactions', 'id'),
        actions: ['GetItem', 'PutItem', 'UpdateItem'],
      },
      { table: table('Customers', 'email'), actions: ['UpdateItem'] },
      {
        table: table('Deliveries', 'transactionId'),
        actions: ['GetItem', 'PutItem', 'UpdateItem'],
      },
    ];

    // ── API: the Nest app in a Lambda function, behind an HTTP API.
    const apiFunction = new LambdaFunction(this, 'ApiFunction', {
      description: 'Checkout API (Nest.js)',
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      code: Code.fromAsset(props.apiCodePath),
      handler: 'dist/lambda.handler',
      memorySize: 1024,
      // The payment call times out first (8 s), so the API can still answer.
      timeout: Duration.seconds(15),
      logGroup: new LogGroup(this, 'ApiLogs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: {
        NODE_ENV: 'production',
        // Nest 12 ships as ES modules and the compiled API is CommonJS: the
        // Lambda runtime needs require(esm) switched on explicitly.
        NODE_OPTIONS: '--enable-source-maps --experimental-require-module',
        DATABASE: 'dynamodb',
        DYNAMODB_TABLE_PREFIX: prefix,
        API_PREFIX: API_PATH,
        // Same domain as the site: no CORS needed.
        CORS_ORIGIN: '',
        ORIGIN_VERIFY_SECRET: props.originSecret,
        TRUST_CDN_HEADERS: 'true',
        PAYMENT_API_URL: props.payment.apiUrl,
        PAYMENT_PUBLIC_KEY: props.payment.publicKey,
        PAYMENT_PRIVATE_KEY: props.payment.privateKey,
        PAYMENT_INTEGRITY_SECRET: props.payment.integritySecret,
        ...(props.payment.eventsSecret
          ? { PAYMENT_EVENTS_SECRET: props.payment.eventsSecret }
          : {}),
        PAYMENT_TIMEOUT_MS: '8000',
        BASE_FEE_IN_CENTS: String(fees.baseInCents),
        DELIVERY_FEE_IN_CENTS: String(fees.deliveryInCents),
      },
    });
    for (const { table: t, actions } of tables) {
      t.grant(apiFunction, ...actions.map((action) => `dynamodb:${action}`));
    }

    const httpApi = new HttpApi(this, 'HttpApi', {
      description: 'Checkout API, only reachable through CloudFront',
      defaultIntegration: new HttpLambdaIntegration('Nest', apiFunction),
      createDefaultStage: false,
    });
    httpApi.addStage('DefaultStage', {
      stageName: '$default',
      autoDeploy: true,
      // Hard ceiling for the whole API, on top of the per-client limit.
      throttle: { rateLimit: 20, burstLimit: 50 },
    });

    // ── Website: private bucket, only CloudFront can read it.
    const siteBucket = new Bucket(this, 'SiteBucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const paymentOrigin = new URL(props.payment.apiUrl).origin;
    const securityHeaders = {
      strictTransportSecurity: {
        accessControlMaxAge: Duration.days(730),
        includeSubdomains: true,
        preload: true,
        override: true,
      },
      contentTypeOptions: { override: true },
      frameOptions: { frameOption: HeadersFrameOption.DENY, override: true },
      referrerPolicy: {
        referrerPolicy: HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
        override: true,
      },
    };
    const webHeaders = new ResponseHeadersPolicy(this, 'WebHeaders', {
      comment: 'Security headers for the React app',
      securityHeadersBehavior: {
        ...securityHeaders,
        contentSecurityPolicy: {
          // The browser only talks to this site and, to tokenize the card,
          // to the payment provider.
          contentSecurityPolicy: [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self'",
            "img-src 'self' data:",
            "font-src 'self'",
            `connect-src 'self' ${paymentOrigin}`,
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
            'upgrade-insecure-requests',
          ].join('; '),
          override: true,
        },
      },
      customHeadersBehavior: {
        customHeaders: [
          {
            header: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
            override: true,
          },
          // Keep other sites from opening this window or embedding its files.
          {
            header: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
            override: true,
          },
          {
            header: 'Cross-Origin-Resource-Policy',
            value: 'same-origin',
            override: true,
          },
        ],
      },
    });
    const apiHeaders = new ResponseHeadersPolicy(this, 'ApiHeaders', {
      comment: 'Security headers for the API (its own CSP stays)',
      securityHeadersBehavior: securityHeaders,
    });

    const apiRequests = new OriginRequestPolicy(this, 'ApiRequests', {
      comment: 'What CloudFront passes on to the API',
      headerBehavior: OriginRequestHeaderBehavior.allowList(
        // The viewer's IP, for the per-client rate limit.
        'CloudFront-Viewer-Address',
        'Content-Type',
        'Accept',
      ),
      queryStringBehavior: OriginRequestQueryStringBehavior.all(),
    });

    const distribution = new Distribution(this, 'Site', {
      comment: 'Checkout: React app and API',
      defaultRootObject: 'index.html',
      httpVersion: HttpVersion.HTTP2_AND_3,
      priceClass: PriceClass.PRICE_CLASS_100,
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: webHeaders,
        compress: true,
      },
      additionalBehaviors: {
        [`${API_PATH}/*`]: {
          origin: new HttpOrigin(
            `${httpApi.apiId}.execute-api.${this.region}.${this.urlSuffix}`,
            {
              protocolPolicy: OriginProtocolPolicy.HTTPS_ONLY,
              customHeaders: { 'x-origin-verify': props.originSecret },
            },
          ),
          viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: AllowedMethods.ALLOW_ALL,
          cachePolicy: CachePolicy.CACHING_DISABLED,
          originRequestPolicy: apiRequests,
          responseHeadersPolicy: apiHeaders,
        },
      },
    });

    new BucketDeployment(this, 'DeploySite', {
      sources: [Source.asset(props.webAssetPath)],
      destinationBucket: siteBucket,
      distribution,
      distributionPaths: ['/*'],
    });

    // ── Cost alarm: free, mails before the monthly budget runs out.
    if (props.alertEmail) {
      const subscribers = [
        { subscriptionType: 'EMAIL', address: props.alertEmail },
      ];
      new CfnBudget(this, 'MonthlyBudget', {
        budget: {
          budgetName: `${prefix}monthly`,
          budgetType: 'COST',
          timeUnit: 'MONTHLY',
          budgetLimit: { amount: props.monthlyBudgetUsd ?? 5, unit: 'USD' },
        },
        notificationsWithSubscribers: [
          {
            notification: {
              notificationType: 'ACTUAL',
              comparisonOperator: 'GREATER_THAN',
              threshold: 50,
              thresholdType: 'PERCENTAGE',
            },
            subscribers,
          },
          {
            notification: {
              notificationType: 'FORECASTED',
              comparisonOperator: 'GREATER_THAN',
              threshold: 100,
              thresholdType: 'PERCENTAGE',
            },
            subscribers,
          },
        ],
      });
    }

    const siteUrl = `https://${distribution.distributionDomainName}`;
    new CfnOutput(this, 'SiteUrl', { value: siteUrl });
    new CfnOutput(this, 'ApiUrl', { value: `${siteUrl}/${API_PATH}` });
    new CfnOutput(this, 'DocsUrl', { value: `${siteUrl}/${API_PATH}/docs` });
    new CfnOutput(this, 'WebhookUrl', {
      value: `${siteUrl}/${API_PATH}/webhooks/payments`,
    });
    new CfnOutput(this, 'TablePrefix', { value: prefix });
  }
}
