#!/bin/bash
# enforce-git-workflow.sh — enforce CONTRIBUTING.md hard rules on Bash tool calls

HOOK_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$HOOK_DIR/../.." && pwd)"
INPUT=$(cat)
if ! COMMAND=$(node "$REPO_ROOT/scripts/hooks/read-tool-command.js" <<< "$INPUT"); then
  echo "Blocked: could not read the Bash command from the hook payload" >&2
  exit 2
fi

# A directory argument, bare or quoted; dir_text reads the text of a match.
DIR_ARG='("([^"]*)"|'\''([^'\'']*)'\''|([^[:space:]]+))'
# The text of the DIR_ARG whose outer group is BASH_REMATCH[$1], with a leading `~` expanded.
dir_text() {
  local text="${BASH_REMATCH[$(($1 + 1))]}${BASH_REMATCH[$(($1 + 2))]}${BASH_REMATCH[$(($1 + 3))]}"
  [[ "$text" == "~" || "$text" == "~/"* ]] && text="$HOME${text:1}"
  printf '%s' "$text"
}
RAW_COMMAND="$COMMAND"
# Read `git -C <dir> push` as `git push`, so every rule also sees git run in another directory.
COMMAND=$(sed -E "s/git[[:space:]]+-C[[:space:]]+$DIR_ARG/git/g" <<< "$RAW_COMMAND")

# Only care about commands that touch git commit/push
if [[ "$COMMAND" != *"git commit"* && "$COMMAND" != *"git push"* ]]; then
  if [[ "$COMMAND" != *"git worktree"* ]]; then
    exit 0
  fi
fi

# One shell command per line, split on && || ; | and &, so each rule checks the
# command it is about and not a neighbour chained to it.
segments() {
  sed -E 's/(&&|\|\||;|\||&)/\n/g' <<< "${1:-$COMMAND}"
}

# `git worktree list` only reads, so it stays allowed; every other worktree subcommand needs the user.
while IFS= read -r SEG; do
  [[ "$SEG" == *"git worktree"* ]] || continue
  if [[ ! "$SEG" =~ git[[:space:]]+worktree[[:space:]]+list([[:space:]]|$) ]]; then
    echo "Blocked: git worktree operations require explicit user confirmation (AGENTS.md Git Worktree Policy)" >&2
    exit 2
  fi
done < <(segments)

# 1) Never `git push --force` — only --force-with-lease is allowed
if [[ "$COMMAND" == *"git push"* ]] && [[ "$COMMAND" =~ (^|[[:space:]])--force([[:space:]]|=|$) ]] && [[ "$COMMAND" != *"--force-with-lease"* ]]; then
  echo "Blocked: use --force-with-lease instead of --force (CONTRIBUTING.md §5/§13)" >&2
  exit 2
fi

# 1b) Never skip the git hooks on a push: .husky/pre-push is what blocks a plain
# `git push` from dev, so `--no-verify` would remove the only guard.
if [[ "$COMMAND" == *"git push"* ]] && [[ "$COMMAND" =~ (^|[[:space:]])--no-verify([[:space:]]|$) ]]; then
  echo "Blocked: git push --no-verify skips .husky/pre-push, which guards protected branches (CONTRIBUTING.md §13)" >&2
  exit 2
fi

# 2) No direct commit while on a protected branch. A push from a protected branch is
# left to rule 3 (explicit refspec) and .husky/pre-push (the refs git actually sends),
# so deleting a merged remote branch or pushing a tag from dev still works.
# A commit is judged by the branch of the directory it runs in: `git -C <dir>`, the `cd <dir>`
# before it, relative to the tool's cwd, so a worktree keeps its own branch. A directory the
# hook cannot resolve (`$VAR`, `cd -`) falls back to the cwd's branch, then this checkout's.
PROTECTED='main|master|dev'
if [[ "$RAW_COMMAND" == *commit* ]]; then
  BASE=$(node -e 'let s="";process.stdin.on("data",(c)=>(s+=c)).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).cwd??""))}catch{}})' <<< "$INPUT")
  [[ -n "$BASE" && -d "$BASE" ]] || BASE="$REPO_ROOT"
  branch_of() { (cd -- "$BASE" 2>/dev/null && cd -- "$1" 2>/dev/null && git rev-parse --abbrev-ref HEAD 2>/dev/null); }
  # A path relative to the directory before it; an absolute or home path stands alone.
  join_dir() { if [[ "$2" == /* || "$2" =~ ^[A-Za-z]: ]]; then printf '%s' "$2"; else printf '%s/%s' "$1" "$2"; fi; }
  FALLBACK=$(branch_of .)
  [[ -n "$FALLBACK" ]] || FALLBACK=$(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null)
  DIR=.
  while IFS= read -r SEG; do
    if [[ "$SEG" =~ ^[[:space:]]*cd[[:space:]]+$DIR_ARG ]]; then
      DIR=$(join_dir "$DIR" "$(dir_text 1)")
      continue
    fi
    [[ "$SEG" =~ git([[:space:]]+-C[[:space:]]+$DIR_ARG)?[[:space:]]+commit([[:space:]]|$) ]] || continue
    TARGET="$DIR"
    [[ -n "${BASH_REMATCH[1]}" ]] && TARGET=$(join_dir "$DIR" "$(dir_text 2)")
    BRANCH=$(branch_of "$TARGET")
    [[ -n "$BRANCH" ]] || BRANCH="$FALLBACK"
    if [[ "$BRANCH" =~ ^($PROTECTED)$ ]]; then
      echo "Blocked: direct commit to protected branch '$BRANCH' is not allowed — create a feature/fix/chore/docs branch from dev (CONTRIBUTING.md §13)" >&2
      exit 2
    fi
  done < <(segments "$RAW_COMMAND")
fi

# 3) No push to a protected branch via explicit refspec, regardless of current branch.
# Check each `git push` segment on its own, so `git fetch origin dev && git push ...`
# is not mistaken for a push to dev. Covers `origin dev` and `origin HEAD:dev`.
while IFS= read -r SEG; do
  [[ "$SEG" == *"git push"* ]] || continue
  if [[ "$SEG" =~ (origin|upstream)[[:space:]]+([^[:space:]]*:)?($PROTECTED)([[:space:]]|$) ]] \
    || [[ "$SEG" =~ [[:space:]][^[:space:]]*:(refs/heads/)?($PROTECTED)([[:space:]]|$) ]]; then
    echo "Blocked: direct push to protected branch via explicit refspec is not allowed — open a Pull Request instead (CONTRIBUTING.md §13). Matched: \"${BASH_REMATCH[0]}\" in: $SEG" >&2
    exit 2
  fi
done < <(segments)

exit 0
