#!/usr/bin/env bash
# Prints which groups of ci.yml jobs the pull request needs, one key=true|false line each
# (`git-policy.mjs ci-scope`). Prints nothing when every job must run:
#   - not a pull request;
#   - a pull request stacked on another branch: changing its base later does not re-run CI,
#     so its checks must already cover the code of the branch below it;
#   - the pull request changes this classification, which must not judge itself.
# Reads the default GitHub Actions variables; needs the history of the base branch.
set -euo pipefail

[[ "${GITHUB_EVENT_NAME:-}" == pull_request ]] || exit 0
case "${GITHUB_BASE_REF:-}" in dev | main) ;; *) exit 0 ;; esac

# --no-renames lists the old path of a moved file too.
files=$(git diff --name-only --no-renames "origin/$GITHUB_BASE_REF...HEAD")
if grep -qE '^scripts/(ci-scope\.sh|git-policy\.mjs)$' <<<"$files"; then exit 0; fi

node "$(dirname "$0")/git-policy.mjs" ci-scope - <<<"$files"
