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

# Command and payload go through stdin, split by a NUL byte: as arguments, a long command or PR body
# overflows the OS argument limit, node never runs, and the hook would let the command through.
# Fail closed when the payload cannot be rebuilt.
if ! PAYLOAD=$({ printf '%s\0' "$COMMAND"; printf '%s' "$INPUT"; } | node -e '
let data = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (data += chunk));
process.stdin.on("end", () => {
  const split = data.indexOf("\0");
  const payload = JSON.parse(data.slice(split + 1));
  process.stdout.write(JSON.stringify({ tool_input: { command: data.slice(0, split) }, cwd: payload.cwd }));
});'); then
  echo "Blocked: could not rebuild the hook payload for check-pr-command" >&2
  exit 2
fi
node "$REPO_ROOT/scripts/check-pr-command.mjs" <<< "$PAYLOAD"
