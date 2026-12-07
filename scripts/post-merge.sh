#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm install --frozen-lockfile
# Billing tables are owned by the app's additive Knex migration. The default
# Drizzle schema is empty; never push it over the existing billing database.
pnpm --filter @workspace/api-server run db:setup
