---
name: delivering-tickets-be-demo
description: Deliver or resume one be-demo ticket end to end, spec through PR, by running the shared delivering-tickets skill with this repository's rules on top. Use it instead of delivering-tickets whenever the user names a ticket to work on in this repository ("làm ticket 104", "làm tiếp #45", "deliver docs/supporting/plan/tasks/todo/<file>.md"). A code review with no ticket to deliver is out of scope.
argument-hint: <ticket-url-or-key-or-file> [spec|plan|code|test-real|verify|review|ship|publish|done] [--lite|--full] [--onboard] | --update
version: 0.4.1
---

# delivering-tickets-be-demo

The **base** skill `delivering-tickets` holds the whole flow: phases, gates, state, `dt`. This file adds only what be-demo changes. Where the two differ, this file wins; everywhere else, the base.

## Base

1. The base lives at `~/.agents/skills/delivering-tickets/` (Windows: `%USERPROFILE%\.agents\skills\delivering-tickets\`). Read its `SKILL.md` and run it as written, with `<skill>` meaning that folder, never this one.
2. Its frontmatter `version` must be 0.6.3 or newer. Folder missing → ask the user to install the base globally and start again:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/LuongCongThanh/delivery-ticket/main/install.sh | bash
   ```

   Older version, or `--update` → `"<skill>/bin/dt" update` (global; no `--project`), show its output and stop.

## be-demo rules

**This file reaches every phase.** Config `paths.overlay` names it, so the base's `start-run` prints `READ` for it even when the base skill was started directly.

**Workflow.** While a ticket is delivered, the base's phases replace `docs/agents/execution-workflow.md` (config `docs.executionWorkflow`): do not run its grill, spec or implement steps on top. That workflow stays for work that is not a ticket.

**Ticket source.** Tickets live in `docs/supporting/plan/tasks/{todo,done,wontfix}/`, exactly one file per ticket number (`pr-policy` R15). The spec phase reads the ticket file and its status the way `docs/agents/issue-tracker.md` (config `docs.issueTracker`) describes; the file changes status only by `docs/agents/ticket-flow.md` step 9, the `docs.ticketFlow` step of the publish phase's PR step. The skill's spec, plan and report go to `.delivery/tickets/<KEY>/` (config `paths.tickets`).

**Open PRs of the ticket (spec).** Before writing the spec, list the open PRs whose branch or title names the ticket: `gh pr list --state open --json number,title,headRefName --jq '.[] | select((.headRefName | test("/<number>-")) or (.title | test("\\(<number>\\)")))'`. `--search` alone misses them, because it does not read branch names. Another machine may already be delivering the ticket with other decisions (#359 for ticket 32). One found → *Needs user*: continue there, close it, or keep both.

**Plan rules by change (plan).** The plan names, for each kind of change it makes, the rule below and how it meets it; review found each one missing from a plan.

| The plan… | Read, and write into the plan |
| --- | --- |
| adds a table or column | `docs/canonical/conventions/prisma-conventions.md`: `created_at`/`updated_at`, plural `@@map` |
| adds a call from one module to another | `docs/canonical/conventions/module-architecture-conventions.md` §7 (the new edge line it adds) and §9 rule 5 (what the caller may import) |
| adds a test | `docs/canonical/testing/strategy.md`: the title starts with the rule code it tests (*Tên test*); ports get in-memory fakes; an API e2e sits under `test/<admin|storefront|shared>/<m>/`, `<m>` the module that owns the route |
| has a ticket number in a traceability Task column | `docs/canonical/testing/traceability.md`: a test for every row that names the ticket, checking the row's scenario as written there (copy it into `test-design.json`); the ticket is done only when they PASS. The rows stay `Not assessed` until the closing commit, which writes the `PASS` cells with the feature commit's SHA |
| adds an API with error responses | one e2e per error row of the spec's API table, through the real caller |
| adds a metric or alert of `docs/canonical/architecture/08-operations.md` | an assertion on the metric's value, not only that it exists |
| changes the outbox queue, `RecurringJobs` or a module the worker imports (`src/worker.module.ts`) | its E2E column lists `test/system/outbox.e2e-spec.ts` and the `test/system/` specs that start the worker: the slice gate runs only the ticket's own specs |

**Path rules (code).** Before writing a new file, read each `.claude/rules/*.md` whose `paths` match it: an agent loads such a rule when it reads a matching file, which a file not yet written never triggers.

**Throwaway worktree (code, a red test outside the slice).** `AGENTS.md` → *Git Worktree Policy* comes first: ask the user (*Needs user*) before `git worktree add`, with the failing test and its output. On a no, the user decides from that evidence whether the test goes to `state.acceptedRedTests`.

**Review.** `docs/agents/code-review.md` governs every review; it overrides the `code-review` companion where they conflict.

**Commit and branch (ship, publish).** Read `docs/agents/git-flow.md` (config `docs.gitFlow`) before the ship commit: it governs the branch name, commit subject, AI attribution, rebase and push. On top of it:

- The commit subject ends with the ticket number in parentheses so the base's `check-ship` finds it: `feat(catalog): reject non-leaf category on product create (118)`.
- After `git-flow.md` §3's rebase onto `origin/dev` (before opening the PR), rerun the slice check on files the rebase touched.

**PR and CI (publish, delivery target `pr`).** Title type follows the code, never `docs` or `test`: the PR carries `.delivery/` files, which `scripts/git-policy.mjs` counts as code. Body and its check follow `docs/agents/git-flow.md` §6. CI's `pr-policy` (R12–R16) checks the branch, the commits and the ticket file; R16 warns while the ticket is not `done`: the base's closing commit clears it, and only a PR that delivers part of the ticket keeps it. After the PR opens, the base's *Monitor* follows CI to `ready-to-merge` and repairs failures the ticket caused, as `git-flow.md` §3 expects. Merge waits for the user to name the PR (`git-flow.md` §7), then squash merges into `dev`.

- Before the first GitHub write, `gh auth status` must show the account the user intends; otherwise stop and ask.

**Guards.** The project's Husky hooks (commit-msg, pre-commit, pre-push) are the guards, so config `guards.gitHooks` is empty: leave `dt install-hooks` and the base's agent hooks uninstalled (`.delivery/onboarding.md` §4). `dt onboard --verify` reports `FAIL block` for `CLAUDE.md` and `.github/copilot-instructions.md`; that is expected, both read the block in `AGENTS.md`.

**Verification by path.** Config `gate.verification` makes `script:tooling-tests` required when `scripts/` or `.husky/` changes, and `script:e2e-contract-report` when a controller or DTO changes; each runs only then.

**Skills.** The companions and every other third-party skill are installed globally, not in this repository: names, sources and the install command are in `docs/agents/global-skills.md`. A skill the flow needs is missing → install it from there and ask the user to restart the session.

**Local database.** `db-seed` and `db-sync` (config `projectScripts`) write the local database: ask before each run.

## Retro

Sort each lesson by where it belongs (base ADR 0006):

- A trap of this repository → `.delivery/gotchas/<topic>.md`, or a fix in the project itself (script, test, config).
- A be-demo rule the flow must follow → this file, with a `CHANGELOG.md` entry and a version bump.
- A flaw in the flow that any project would hit → an issue or PR on `LuongCongThanh/delivery-ticket`; it reaches this repository through `dt update`.

Edit this skill only under `.agents/skills/` (Codex, Copilot), then copy the folder over `.claude/skills/delivering-tickets-be-demo/` (Claude Code) in the same commit: nothing else keeps the two copies identical.
