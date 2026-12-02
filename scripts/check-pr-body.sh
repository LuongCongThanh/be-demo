#!/usr/bin/env bash
# Synced from the fashion-store workspace (shared/git/). Edit it there, not here.
# Checks a PR body against .github/pull_request_template.md for local guards and scripts.
#   scripts/check-pr-body.sh body.md        a file
#   BODY="..." scripts/check-pr-body.sh     an environment variable
#   ... | scripts/check-pr-body.sh          stdin
# TITLE="fix(cart): ..." also checks that the ticked Type is the title's type.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
policy="$root/scripts/git-policy.mjs"
title=()
[[ -n "${TITLE:-}" ]] && title=("$TITLE")
if [[ $# -gt 0 ]]; then
  node "$policy" pr "$1" ${title[@]+"${title[@]}"}
elif [[ -n "${BODY:-}" ]]; then
  printf '%s' "$BODY" | node "$policy" pr - ${title[@]+"${title[@]}"}
else
  node "$policy" pr - ${title[@]+"${title[@]}"}
fi
