---
name: delivering-tickets-be-demo
description: Deliver or resume one be-demo ticket end to end, spec through PR, by running the shared delivering-tickets skill with this repository's rules on top. Use it instead of delivering-tickets whenever the user names a ticket to work on in this repository ("làm ticket 104", "làm tiếp #45", "deliver docs/supporting/plan/tasks/todo/<file>.md"). A code review with no ticket to deliver is out of scope.
argument-hint: <ticket-url-or-key-or-file> [spec|plan|code|test-real|verify|review|ship|done] [--lite|--full] [--onboard] | --update
version: 0.2.1
---

# delivering-tickets-be-demo

The **base** skill `delivering-tickets` holds the whole flow: phases, gates, state, `dt`. This file adds only what be-demo changes. Where the two differ, this file wins; everywhere else, the base.

## Base

1. The base lives at `~/.agents/skills/delivering-tickets/` (Windows: `%USERPROFILE%\.agents\skills\delivering-tickets\`). Read its `SKILL.md` and run it as written, with `<skill>` meaning that folder, never this one.
2. Its frontmatter `version` must be 0.2.2 or newer. Folder missing → ask the user to install the base globally and start again:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/LuongCongThanh/delivery-ticket/main/install.sh | bash
   ```

   Older version, or `--update` → `"<skill>/bin/dt" update` (global; no `--project`), show its output and stop.

## be-demo rules

**This file reaches every phase.** Config `paths.overlay` names it, so the base's `start-run` prints `READ` for it even when the base skill was started directly; where the two differ, this file wins.

**Workflow.** While a ticket is delivered, the base's phases replace `docs/agents/execution-workflow.md` (config `docs.executionWorkflow`): do not run its grill, spec or implement steps on top. That workflow stays for work that is not a ticket.

**Ticket source.** Tickets live in `docs/supporting/plan/tasks/{todo,done,wontfix}/`, exactly one file per ticket number (`pr-policy` R15). Phase 1 reads the ticket file and its status the way `docs/agents/issue-tracker.md` (config `docs.issueTracker`) describes; the file changes status only by `docs/agents/ticket-flow.md`, in phase 6. The skill's spec, plan and report go to `.delivery/tickets/<KEY>/` (config `paths.tickets`).

**Throwaway worktree (phase 3, a red test outside the slice).** `AGENTS.md` → *Git Worktree Policy* comes first: ask the user (*Needs user*) before `git worktree add`, with the failing test and its output. On a no, the user decides from that evidence whether the test goes to `state.acceptedRedTests`.

**Review (phase 5).** `docs/agents/code-review.md` governs every review; it overrides the `code-review` companion where they conflict.

**Commit and branch (phases 6–7).**

- Branch: `feature/`, `fix/`, `chore/` or `docs/` + kebab-case name from `dev`, ticket number first (`feature/54-google-login-lock-check`; `docs/agents/git-flow.md`).
- Subject: Conventional Commit (config `git.commitFormat`), English, at most 90 characters (`docs/agents/git-flow.md` §4: squash adds ` (#PR)`), ending with the ticket number in parentheses so the base's `check-ship` finds it: `feat(catalog): reject non-leaf category on product create (118)`.
- Commits, PR title and PR body credit the human contributor only: the commit-msg hook and CI (`scripts/git-policy.mjs`) reject AI attribution and trailers.
- Before the first push of the PR: `git fetch origin dev && git rebase origin/dev`, rerun the slice check on files the rebase touched, then push; a branch already on origin is pushed with `git push --force-with-lease`.
- Push rejected in phase 7 → rebase (config `git.pushRejected: "rebase"`); conflicts are resolved the base's way.

**PR (phase 6, `git.flow: "pr"`).** Title type follows the code, never `docs` or `test`: the PR carries `.delivery/` files, which `scripts/git-policy.mjs` counts as code. Body from `.github/pull_request_template.md`, written to a file and checked with `TITLE="<PR title>" bash scripts/check-pr-body.sh <file>` before `gh pr create --base dev --body-file <file>`. CI's `pr-policy` (R12–R16) checks the branch, the commits and the ticket file; R16 warns while the ticket is not `done`: the base's closing commit clears it, and only a PR that delivers part of the ticket keeps it.

**Guards.** The project's Husky hooks (commit-msg, pre-commit, pre-push) are the guards, so config `guards.gitHooks` is empty: leave `dt install-hooks` and the base's agent hooks uninstalled (`.delivery/onboarding.md` §4). `dt onboard --verify` reports `FAIL block` for `CLAUDE.md` and `.github/copilot-instructions.md`; that is expected, both read the block in `AGENTS.md`.

**Local database.** `db-seed` and `db-sync` (config `projectScripts`) write the local database: ask before each run.

## Retro

Sort each lesson by where it belongs (base ADR 0006):

- A trap of this repository → `.delivery/gotchas/<topic>.md`, or a fix in the project itself (script, test, config).
- A be-demo rule the flow must follow → this file, with a `CHANGELOG.md` entry and a version bump.
- A flaw in the flow that any project would hit → an issue or PR on `LuongCongThanh/delivery-ticket`; it reaches this repository through `dt update`.

Edit this skill only under `.agents/skills/`; `npm run agents:sync` mirrors it to `.claude/skills/` and `.github/skills/`.
