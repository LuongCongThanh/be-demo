#!/usr/bin/env bash
# Bring the local e2e DB to this checkout's migrations and seed it, as the CI e2e job does.
#   bash scripts/test-db-sync.sh           migrate deploy + seed
#   bash scripts/test-db-sync.sh --reset   migrate reset + seed (drops every row: ask the user first)
# Loads .env.test itself and stops unless its DATABASE_URL is a *_test DB, so it never touches the dev DB.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a
. ./.env.test
set +a
case "${DATABASE_URL:-}" in
  *_test | *_test\?*) ;;
  *)
    echo "DATABASE_URL in .env.test is not a *_test DB" >&2
    exit 1
    ;;
esac
case "${1:-}" in
  --reset) npx prisma migrate reset --force --config prisma7.config.ts ;;
  '') npx prisma migrate deploy --config prisma7.config.ts ;;
  *)
    echo "Usage: bash scripts/test-db-sync.sh [--reset]" >&2
    exit 2
    ;;
esac
npm run db:seed
