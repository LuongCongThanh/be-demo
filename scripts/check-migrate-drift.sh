#!/usr/bin/env bash
# Migration drift against the test DB: the same diff as the CI e2e job (.github/workflows/ci.yml).
# Loads .env.test and stops when its DATABASE_URL is not a *_test DB, so it never reads the dev DB.
# A script, not an inline command: `dt` runs gate commands through cmd.exe on Windows.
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
npx prisma migrate diff --config prisma7.config.ts --from-config-datasource --to-schema prisma/schema --exit-code
