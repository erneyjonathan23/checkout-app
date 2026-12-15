import { App } from "aws-cdk-lib";
import { CheckoutStack } from "../lib/checkout-stack";
import { stackPropsFromEnv } from "../lib/config";

const app = new App();
new CheckoutStack(app, "CheckoutApp", {
  ...stackPropsFromEnv(process.env),
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "us-east-1",
  },
  description: "Checkout: React app, Nest API on Lambda and DynamoDB",
});
