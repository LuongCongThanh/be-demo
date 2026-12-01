#!/usr/bin/env bash
# Fail when a dependency update changes the API Contract (task 68).
#   scripts/check-dependency-contract.sh <base-ref> [summary-file]
# Run after `npm run openapi:write`: compares the contract generated from this branch with the one on
# <base-ref>. Needs `oasdiff` on PATH. Writes the oasdiff summary to stdout and to [summary-file].
set -euo pipefail

base=${1:?usage: check-dependency-contract.sh <base-ref> [summary-file]}
summary=${2:-/dev/null}
CONTRACT=docs/openapi/openapi.json

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git show "$base:$CONTRACT" >"$work/base.json"

if cmp -s "$work/base.json" "$CONTRACT"; then
  echo "The dependency update leaves the API Contract unchanged."
  exit 0
fi

{
  echo "## The dependency update changes the API Contract"
  echo
  echo "A dependency PR must not change \`$CONTRACT\`. See \`docs/agents/dependency-contract-change.md\`."
  echo
  echo "### Breaking (oasdiff)"
  echo
  echo '```text'
  oasdiff breaking "$work/base.json" "$CONTRACT" || true
  echo '```'
  echo
  echo "### All changes (oasdiff)"
  echo
  echo '```text'
  oasdiff changelog "$work/base.json" "$CONTRACT" || true
  echo '```'
} | tee -a "$summary"
exit 1
