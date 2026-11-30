#!/usr/bin/env bash
# Synced from the fashion-store workspace (shared/git/). Edit it there, not here.
# Checks the PR body in $BODY (or stdin) against .github/pull_request_template.md, for local guards and scripts.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
if [[ -n "${BODY:-}" ]]; then printf '%s' "$BODY"; else cat; fi | node "$root/scripts/git-policy.mjs" pr -
