#!/usr/bin/env bash
# Deletes everything the deployment created (tables and their data included),
# so the review account stops costing anything.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/infra"
[[ -d "$ROOT/infra/build/api" && -d "$ROOT/infra/build/web" ]] \
  || { echo "Run scripts/deploy.sh --synth first (CDK needs the built files)"; exit 1; }
export API_CODE_PATH="$ROOT/infra/build/api" WEB_ASSET_PATH="$ROOT/infra/build/web"
set -a; source "$ROOT/backend/.env"; set +a
export ORIGIN_SECRET="$(cat "$ROOT/infra/.origin-secret")"
export CDK_DEFAULT_REGION="${AWS_REGION:-us-east-1}"
npx cdk destroy CheckoutApp
