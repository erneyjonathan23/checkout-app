import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { CheckoutStack, type CheckoutStackProps } from '../lib/checkout-stack';

const SECRET = 'x'.repeat(40);

const assetDir = (file: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'checkout-'));
  writeFileSync(join(dir, file), '// test asset');
  return dir;
};

const synth = (overrides: Partial<CheckoutStackProps> = {}) => {
  const app = new App();
  const stack = new CheckoutStack(app, 'Test', {
    env: { account: '123456789012', region: 'us-east-1' },
    apiCodePath: assetDir('lambda.js'),
    webAssetPath: assetDir('index.html'),
    payment: {
      apiUrl: 'https://payments.example.com/v1',
      publicKey: 'pub_test',
      privateKey: 'prv_test',
      integritySecret: 'integrity_test',
    },
    originSecret: SECRET,
    ...overrides,
  });
  return Template.fromStack(stack);
};

describe('CheckoutStack', () => {
  const template = synth();

  it('creates one on-demand table per entity with the keys the API uses', () => {
    const keys = {
      'checkout-products': 'id',
      'checkout-transactions': 'id',
      'checkout-customers': 'email',
      'checkout-deliveries': 'transactionId',
    };
    template.resourceCountIs('AWS::DynamoDB::Table', 4);
    for (const [tableName, key] of Object.entries(keys)) {
      template.hasResourceProperties('AWS::DynamoDB::Table', {
        TableName: tableName,
        BillingMode: 'PAY_PER_REQUEST',
        KeySchema: [{ AttributeName: key, KeyType: 'HASH' }],
      });
    }
  });

  it('runs the API on Lambda with DynamoDB and the CDN-only settings', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs24.x',
      Architectures: ['arm64'],
      Handler: 'dist/lambda.handler',
      Environment: {
        Variables: Match.objectLike({
          DATABASE: 'dynamodb',
          NODE_OPTIONS: Match.stringLikeRegexp('--experimental-require-module'),
          API_PREFIX: 'api',
          CORS_ORIGIN: '',
          ORIGIN_VERIFY_SECRET: SECRET,
          TRUST_CDN_HEADERS: 'true',
          PAYMENT_PRIVATE_KEY: 'prv_test',
          BASE_FEE_IN_CENTS: '300000',
        }),
      },
    });
  });

  it('gives the API the webhook secret only when there is one', () => {
    const withEvents = synth({
      payment: {
        apiUrl: 'https://payments.example.com/v1',
        publicKey: 'pub_test',
        privateKey: 'prv_test',
        integritySecret: 'integrity_test',
        eventsSecret: 'events_test',
      },
    });
    withEvents.hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({ PAYMENT_EVENTS_SECRET: 'events_test' }),
      },
    });
    template.hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          PAYMENT_EVENTS_SECRET: Match.absent(),
        }),
      },
    });
    template.hasOutput('WebhookUrl', {});
  });

  it('lets the API read and write only its own tables', () => {
    const policies = template.findResources('AWS::IAM::Policy');
    const apiPolicy = Object.entries(policies).find(([id]) =>
      id.startsWith('ApiFunctionServiceRoleDefaultPolicy'),
    );
    expect(apiPolicy).toBeDefined();
    const statements = (
      apiPolicy![1] as {
        Properties: { PolicyDocument: { Statement: { Resource: unknown }[] } };
      }
    ).Properties.PolicyDocument.Statement;
    const actions = statements.flatMap(
      (st) => (st as unknown as { Action: string | string[] }).Action,
    );
    expect(new Set(actions)).toEqual(
      new Set([
        'dynamodb:GetItem',
        'dynamodb:Scan',
        'dynamodb:UpdateItem',
        'dynamodb:PutItem',
      ]),
    );
    expect(JSON.stringify(statements)).not.toContain('"*"');
    expect(actions).not.toContain('dynamodb:DeleteItem');
  });

  it('caps the whole API with a stage throttle', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      StageName: '$default',
      DefaultRouteSettings: {
        ThrottlingRateLimit: 20,
        ThrottlingBurstLimit: 50,
      },
    });
  });

  it('keeps the site bucket private and HTTPS only', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
    template.hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Deny',
            Condition: { Bool: { 'aws:SecureTransport': 'false' } },
          }),
        ]),
      },
    });
  });

  it('serves the app and /api/* from one HTTPS domain', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
        }),
        CacheBehaviors: [
          Match.objectLike({
            PathPattern: 'api/*',
            ViewerProtocolPolicy: 'redirect-to-https',
            AllowedMethods: Match.arrayWith(['POST']),
            // Managed policy CachingDisabled: payments are never cached.
            CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
          }),
        ],
        Origins: Match.arrayWith([
          Match.objectLike({
            OriginCustomHeaders: [
              { HeaderName: 'x-origin-verify', HeaderValue: SECRET },
            ],
          }),
        ]),
      }),
    });
  });

  it('passes the viewer address on to the API for the rate limit', () => {
    template.hasResourceProperties('AWS::CloudFront::OriginRequestPolicy', {
      OriginRequestPolicyConfig: Match.objectLike({
        HeadersConfig: {
          HeaderBehavior: 'whitelist',
          Headers: Match.arrayWith(['CloudFront-Viewer-Address']),
        },
      }),
    });
  });

  it('sends security headers, with a CSP that only allows the payment provider', () => {
    template.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
      ResponseHeadersPolicyConfig: Match.objectLike({
        SecurityHeadersConfig: Match.objectLike({
          ContentSecurityPolicy: {
            ContentSecurityPolicy: Match.stringLikeRegexp(
              "connect-src 'self' https://payments\\.example\\.com;",
            ),
            Override: true,
          },
          StrictTransportSecurity: Match.objectLike({
            AccessControlMaxAgeSec: 63072000,
          }),
          FrameOptions: { FrameOption: 'DENY', Override: true },
        }),
        CustomHeadersConfig: {
          Items: Match.arrayWith([
            Match.objectLike({
              Header: 'Cross-Origin-Opener-Policy',
              Value: 'same-origin',
            }),
            Match.objectLike({
              Header: 'Cross-Origin-Resource-Policy',
              Value: 'same-origin',
            }),
          ]),
        },
      }),
    });
  });

  it('uploads the built app and refreshes the CDN cache', () => {
    template.hasResourceProperties('Custom::CDKBucketDeployment', {
      DistributionPaths: ['/*'],
    });
  });

  it('adds no budget unless an alert address is given', () => {
    template.resourceCountIs('AWS::Budgets::Budget', 0);
  });

  it('mails the alert address before the monthly budget runs out', () => {
    const withBudget = synth({
      alertEmail: 'alerts@example.com',
      monthlyBudgetUsd: 3,
      tablePrefix: 'shop-',
      fees: { baseInCents: 100, deliveryInCents: 200 },
    });
    withBudget.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: Match.objectLike({
        BudgetLimit: { Amount: 3, Unit: 'USD' },
        TimeUnit: 'MONTHLY',
      }),
      NotificationsWithSubscribers: Match.arrayWith([
        Match.objectLike({
          Subscribers: [
            { SubscriptionType: 'EMAIL', Address: 'alerts@example.com' },
          ],
        }),
      ]),
    });
    withBudget.hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'shop-products',
    });
    withBudget.hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({ DELIVERY_FEE_IN_CENTS: '200' }),
      },
    });
  });

  it('uses a 5 USD budget by default', () => {
    synth({ alertEmail: 'alerts@example.com' }).hasResourceProperties(
      'AWS::Budgets::Budget',
      { Budget: Match.objectLike({ BudgetLimit: { Amount: 5, Unit: 'USD' } }) },
    );
  });
});
