#!/bin/bash
# check-pr-command.sh — PreToolUse (Bash): before `gh pr create` / `gh pr edit` sends a PR body, check it
# with the pr-body CI rules; before a PR merge (`gh pr merge`, or the merge endpoint through `gh api`),
# ask the user. Logic and tests live in scripts/check-pr-command.mjs (docs/agents/git-flow.md sections 6–7).
#
# This wrapper reads the command from any agent's payload shape (read-tool-command.js) and hands the
# script the Claude-shaped payload it expects, so every agent reaches the same outcome.

HOOK_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$HOOK_DIR/../.." && pwd)"
INPUT=$(cat)
if ! COMMAND=$(node "$REPO_ROOT/scripts/hooks/read-tool-command.js" <<< "$INPUT"); then
  echo "Blocked: could not read the Bash command from the hook payload" >&2
  exit 2
fi

PAYLOAD=$(node -e 'const p=JSON.parse(process.argv[1]);process.stdout.write(JSON.stringify({tool_input:{command:process.argv[2]},cwd:p.cwd}))' "$INPUT" "$COMMAND")
node "$REPO_ROOT/scripts/check-pr-command.mjs" <<< "$PAYLOAD"
