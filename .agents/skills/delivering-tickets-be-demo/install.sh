#!/usr/bin/env bash
# One-command install of the delivering-tickets skill (macOS, Linux, Git Bash on Windows).
#   curl -fsSL <raw>/install.sh | bash                            # global: every project on this machine
#   curl -fsSL <raw>/install.sh | bash -s -- --project            # this project only (run from its root)
#   curl -fsSL <raw>/install.sh | bash -s -- --project --dir PATH # another project
#   ... --dry-run                                                  # clone or update, then print the plan only
# Env: DT_REPO (git URL), DT_REF (branch or tag, default main).
set -euo pipefail

REPO="${DT_REPO:-https://github.com/LuongCongThanh/delivery-ticket.git}"
REF="${DT_REF:-main}"
NAME="delivering-tickets"
SCOPE="global"
DIR="$PWD"
DRY_RUN=0

die() { echo "delivering-tickets: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --project) SCOPE="project" ;;
    --global) SCOPE="global" ;;
    --dir) [ $# -ge 2 ] || die "--dir needs a path"; DIR="$2"; shift ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,7p' "$0" 2>/dev/null || true; exit 0 ;;
    *) die "unknown option: $1" ;;
  esac
  shift
done

command -v git >/dev/null 2>&1 || die "git is required"
command -v node >/dev/null 2>&1 || die "Node.js >= 18.17 is required"
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>18||(a===18&&b>=17)?0:1)' \
  || die "Node.js >= 18.17 is required (found $(node --version))"

if [ "$SCOPE" = "project" ]; then
  [ -d "$DIR" ] || die "project folder not found: $DIR"
  DIR="$(cd "$DIR" && pwd)"
  DEST="$DIR/.agents/skills/$NAME"
else
  DEST="$HOME/.agents/skills/$NAME"
fi

if [ -d "$DEST/.git" ]; then
  echo "UPDATE $DEST"
  git -C "$DEST" pull --ff-only --quiet
elif [ -e "$DEST" ]; then
  die "$DEST exists and is not a git clone of the skill: move it aside, then rerun"
else
  echo "CLONE $REPO ($REF) -> $DEST"
  mkdir -p "$(dirname "$DEST")"
  git clone --quiet --depth 1 --branch "$REF" "$REPO" "$DEST"
fi

ARGS=()
[ "$DRY_RUN" = 1 ] || ARGS+=(--apply)
[ "$SCOPE" = "project" ] && ARGS+=(--project --dir "$DIR")
node "$DEST/scripts/install.mjs" "${ARGS[@]}"

if [ "$DRY_RUN" = 1 ]; then
  echo "DRY RUN ($SCOPE): skill cloned or updated, nothing linked or installed. Rerun without --dry-run to apply."
else
  echo "DONE ($SCOPE). Restart your agent session so it loads the skill."
fi
