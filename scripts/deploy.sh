#!/usr/bin/env bash
# Deploys the whole checkout to AWS with one command:
#   1. builds the API (with its production dependencies) and the React app,
#   2. creates or updates the CDK stack (DynamoDB, Lambda, HTTP API, S3, CloudFront),
#   3. loads the sample products and checks that the API answers.
#
# Usage:
#   scripts/deploy.sh             deploy
#   scripts/deploy.sh --synth     only build and generate the CloudFormation template
#
# Settings come from backend/.env (payment keys, fees). Optional:
#   ALERT_EMAIL=you@example.com   monthly budget alarm by email
#   MONTHLY_BUDGET_USD=5          its limit (default 5)
#   DEPLOY_REGION=us-east-2       region (default: the AWS CLI's region, else us-east-1)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD="$ROOT/infra/build"
SYNTH_ONLY=false
[[ "${1:-}" == "--synth" ]] && SYNTH_ONLY=true

step() { printf '\n\033[1m▸ %s\033[0m\n' "$1"; }
fail() { printf '\033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }

# ── Settings ─────────────────────────────────────────────────────────────
[[ -f "$ROOT/backend/.env" ]] || fail "Missing backend/.env (copy backend/.env.example)"
set -a
# shellcheck disable=SC1091
source "$ROOT/backend/.env"
set +a
# The AWS CLI's region wins over backend/.env, which is for local DynamoDB:
# new accounts may only use their home region.
DEPLOY_REGION="${DEPLOY_REGION:-$(aws configure get region 2>/dev/null || true)}"
export AWS_REGION="${DEPLOY_REGION:-us-east-1}"
export AWS_DEFAULT_REGION="$AWS_REGION"
export CDK_DEFAULT_REGION="$AWS_REGION"
for name in PAYMENT_API_URL PAYMENT_PUBLIC_KEY PAYMENT_PRIVATE_KEY PAYMENT_INTEGRITY_SECRET; do
  [[ -n "${!name:-}" ]] || fail "$name is empty in backend/.env"
done

# Secret CloudFront sends to the API: created once, kept out of git.
SECRET_FILE="$ROOT/infra/.origin-secret"
if [[ ! -s "$SECRET_FILE" ]]; then
  (umask 077 && openssl rand -hex 32 > "$SECRET_FILE")
fi
export ORIGIN_SECRET="$(cat "$SECRET_FILE")"

if ! $SYNTH_ONLY; then
  command -v aws >/dev/null || fail "Install the AWS CLI first: brew install awscli"
  aws sts get-caller-identity --query Account --output text >/dev/null 2>&1 \
    || fail "No AWS session. Sign in with: aws login"
  export CDK_DEFAULT_ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
  # Hand the CLI session (aws login, SSO…) to CDK as temporary credentials.
  eval "$(aws configure export-credentials --format env)"
  echo "  Account $CDK_DEFAULT_ACCOUNT, region $AWS_REGION"
fi

# ── 1. Build ─────────────────────────────────────────────────────────────
step "Building the API"
rm -rf "$BUILD" && mkdir -p "$BUILD/api"
(cd "$ROOT/backend" && npm ci --silent && npm run build --silent)
cp -R "$ROOT/backend/dist" "$BUILD/api/dist"
cp "$ROOT/backend/package.json" "$ROOT/backend/package-lock.json" "$BUILD/api/"
(cd "$BUILD/api" && npm ci --omit=dev --ignore-scripts --silent)
rm -rf "$BUILD/api/dist/scripts" && find "$BUILD/api/dist" -name '*.d.ts' -delete
echo "  API package: $(du -sh "$BUILD/api" | cut -f1)"

step "Building the web app"
# The app calls the API on its own domain (/api), through CloudFront.
(cd "$ROOT/frontend" && npm ci --silent && \
  VITE_API_URL=/api \
  VITE_PAYMENT_API_URL="$PAYMENT_API_URL" \
  VITE_PAYMENT_PUBLIC_KEY="$PAYMENT_PUBLIC_KEY" \
  npm run build --silent)
cp -R "$ROOT/frontend/dist" "$BUILD/web"

export API_CODE_PATH="$BUILD/api"
export WEB_ASSET_PATH="$BUILD/web"

# ── 2. Infrastructure ────────────────────────────────────────────────────
cd "$ROOT/infra"
npm ci --silent
if $SYNTH_ONLY; then
  step "Generating the CloudFormation template (nothing is deployed)"
  npx cdk synth --quiet
  echo "  Template: infra/cdk.out/CheckoutApp.template.json"
  exit 0
fi

step "Preparing the AWS account for CDK (only the first time)"
npx cdk bootstrap "aws://$CDK_DEFAULT_ACCOUNT/$AWS_REGION" >/dev/null

step "Deploying (the first time CloudFront takes 5 to 10 minutes)"
npx cdk deploy CheckoutApp --require-approval never --outputs-file "$BUILD/outputs.json"

output() { node -e "console.log(require('$BUILD/outputs.json').CheckoutApp['$1'])"; }
SITE_URL="$(output SiteUrl)"
TABLE_PREFIX="$(output TablePrefix)"

# ── 3. Data and smoke test ───────────────────────────────────────────────
step "Loading the sample products"
(cd "$ROOT" && DATABASE=dynamodb DYNAMODB_TABLE_PREFIX="$TABLE_PREFIX" \
  node backend/dist/scripts/setup-database.js)

step "Checking the deployment"
for _ in $(seq 1 30); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "$SITE_URL/api/products" || true)"
  [[ "$code" == "200" ]] && break
  sleep 10
done
[[ "$code" == "200" ]] || fail "The API did not answer at $SITE_URL/api/products (HTTP $code)"

printf '\n\033[32m✓ Deployed\033[0m\n'
echo "  App:     $SITE_URL"
echo "  API:     $SITE_URL/api"
echo "  Swagger: $SITE_URL/api/docs"
