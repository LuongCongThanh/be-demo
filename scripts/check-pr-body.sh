#!/usr/bin/env bash
# Synced from the fashion-store workspace (shared/git/). Edit it there, not here.
# Checks a PR body against .github/pull_request_template.md for local guards and scripts.
#   scripts/check-pr-body.sh body.md        a file
#   BODY="..." scripts/check-pr-body.sh     an environment variable
#   ... | scripts/check-pr-body.sh          stdin
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
policy="$root/scripts/git-policy.mjs"
if [[ $# -gt 0 ]]; then
  node "$policy" pr "$1"
elif [[ -n "${BODY:-}" ]]; then
  printf '%s' "$BODY" | node "$policy" pr -
else
  node "$policy" pr -
fi
