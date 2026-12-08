#!/bin/bash
# check-swagger-completeness.sh — reminder-only check for docs/canonical/conventions/api-rules.md
# §B4 (DTO example data) and §B12 (per-route @ApiOperation summary).
#
# Non-blocking: heuristic grep counts can false-positive (e.g. a field that
# legitimately has no useful example), so this only injects a reminder via
# additionalContext — it never exits non-zero, never blocks the tool call.

HOOK_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$HOOK_DIR/../.." && pwd)"
INPUT=$(cat)

emit_reminder() {
  local message="$1"
  node -e 'let m=process.argv[1];console.log(JSON.stringify({additionalContext:m,hookSpecificOutput:{hookEventName:"PostToolUse",additionalContext:m}}))' "$message"
}

# Codex apply_patch can touch several files; check each one.
while IFS= read -r FILE_PATH; do
  FILE_PATH="${FILE_PATH//\\//}"
  [[ "$FILE_PATH" == /* || "$FILE_PATH" =~ ^[A-Za-z]:/ ]] || FILE_PATH="$REPO_ROOT/$FILE_PATH" # C:/... is absolute on Windows
  [[ -f "$FILE_PATH" ]] || continue
  BASENAME="${FILE_PATH##*/}"
  if [[ "$BASENAME" == *.controller.ts || "$BASENAME" == create-*.dto.ts || "$BASENAME" == update-*.dto.ts ]]; then
    while IFS= read -r reminder; do
      [[ -n "$reminder" ]] && emit_reminder "Reminder (docs/canonical/conventions/api-rules.md §R8): $reminder"
    done < <(cd "$REPO_ROOT" && npx --no tsx scripts/check-swagger-completeness.ts --hook "$FILE_PATH")
  fi
done < <(node "$REPO_ROOT/scripts/hooks/read-tool-paths.js" <<< "$INPUT")

exit 0
