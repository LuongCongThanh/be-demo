#!/usr/bin/env bash
# usage: OXLINT=/path/to/oxlint bash run.sh <config.json>
# Run from this directory (override globs are resolved relative to the config file).
cd "$(dirname "$0")" || exit 1
${OXLINT:-npx oxlint} -c "$1" -f unix src 2>&1 | sort
