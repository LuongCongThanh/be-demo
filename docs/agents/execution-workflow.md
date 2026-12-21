# Repository Task Workflow

Use this workflow for repository analysis, planning, implementation, documentation, Git, and GitHub tasks.

## Continue from a natural-language prompt

“Continue”, “tiếp tục đi”, “go on”, and similar prompts resume the latest active request at its first unfinished phase. Use the conversation and worktree as state; do not restart a completed phase or ask the user to repeat settled requirements.

A ticket in progress resumes through `delivering-tickets-be-demo`, which keeps its own state. Otherwise route the continuation through the current phase: unresolved requirements → `grill-with-docs`; clarified work that needs a ticket → `to-tickets`; a quick change → finish it and verify. Do not treat “continue” as permission for a commit, push, rebase, merge, or PR. If no active request exists or the continuation target is ambiguous, ask one focused question.

Every skill named here is installed globally, not in the repository; [`AGENTS.md`](../../AGENTS.md#natural-language-skill-routing-and-continuation) says what to do when one is missing.

## 0. Choose the path by blast radius, not line count

A one-line change to `JWT_EXPIRES_IN`, CORS, rate limits, pool sizes, or a feature flag still changes behavior or security, so it is not Quick.

- **Quick**: requirements are fully clear, the change is local, and it touches no public behavior, API contract, schema or data, auth, security or permissions, and no more than one module. A mechanical refactor or docs change that stays local is Quick too. Make the change (a focused test first when it changes behavior), run `npm run lint` and the affected tests, then report.
- **Behavior change, feature or fix**: deliver it as a ticket with `delivering-tickets-be-demo`. A ticket number or file already named → use it. None yet → shape the request with `grill-with-docs`, write the ticket file in `docs/supporting/plan/tasks/todo/` with `to-tickets` the way `docs/agents/issue-tracker.md` describes, then deliver it. The ticket skill covers spec, plan, code, verification, review, commit, PR and CI.
- **A PR for work without a ticket** (a Quick change, docs, tooling): only on the user's explicit request to ship or open a PR. That request authorizes verify, review, rebase onto `dev`, push and the PR; merging and branch cleanup still need their own word. In order: run `npm run lint`, `npm run typecheck` and the affected tests, plus `npm run test:scripts` when `scripts/` or a hook changes and `npm run build` or `npm run test:e2e` when the change needs them; review the diff per `docs/agents/code-review.md`; rebase per `docs/agents/git-flow.md` §3 (conflicts → stop and let the user resolve them, never `--ours`/`--theirs` on your own; a rebase that changed code → verify again); push, then open the PR per §6 and stop as §3 says. A fix after the push is a new commit.

When the size is unclear, take the path with the stronger verification. Do not split one vertical behavior across agents by layer or file type, and do not mix a competing skill family into a step this path already covers.

## 1. Understand the request

- Classify the request as review, explanation, plan, or implementation. If implementation is requested, complete it rather than stopping after a plan.
- Before any code review and before opening a PR, follow the [repository review policy](../../AGENTS.md#shared-ai-code-review). Treat it as the single source of truth; do not duplicate its checklist here.
- Identify the requested outcome, scope, and evidence that will prove completion. Use repository instructions and conventions to resolve routine details; ask only when a consequential choice remains ambiguous.

### Preflight for ambiguous or consequential work

- Before a multi-step, high-impact, irreversible, or unclear task, give the user a concise understanding brief before changing files: goal, relevant context and authoritative sources, inputs/data, one correct example when it clarifies expected behavior, in-scope and out-of-scope work, assumptions or open decisions, and observable completion criteria.
- State what is intentionally not being changed and what remains on hold. For unresolved consequential decisions, ask focused questions and wait for confirmation before acting.
- For a clear, low-risk task, restate the request in one sentence and proceed without an extra approval round. Pause only if inspection reveals a material conflict or missing decision.
- Carry forward a relevant context summary, not the entire conversation. Separate verified facts from assumptions, and describe “done” by its acceptance checks rather than an estimated time.

## 2. Inspect before changing

- Read applicable `AGENTS.md` files, the relevant task or acceptance criteria, and the conventions for the files being changed.
- Check `git status` and the existing diff before editing. Treat pre-existing and untracked work as user-owned: preserve it, keep it out of the task, and never overwrite, revert, or include it accidentally.
- Before deleting or replacing content, verify that the request or accepted task requires it. If that is unclear, ask first.

## 3. Execute to completion

- Make the smallest change that satisfies the full requested scope.
- For implementation requests, continue through the requested documentation and verification steps. If blocked, state the precise blocker and what remains; do not report the task as complete.
- For multi-step work, give brief progress updates at meaningful phase changes. Report an agent as running only after verifying its status.
- Reply in the user's language. For project documents, preserve the file's existing language unless asked to change it.

## 4. Verify the result

- Compare the final diff with the request. Confirm every requested outcome is addressed and there are no unrelated edits or unexpected deletions.
- Run the smallest relevant checks. Report only commands actually run and their actual results; identify skipped checks and why.
- For PR creation or editing, read `.github/pull_request_template.md`, `.github/workflows/pr-title-check.yml`, and `.github/workflows/pr-body-check.yml`. Preserve required headings and fields, use an allowed Conventional Commit title, and validate the final body against the workflow. Never claim a check passed if it was not run.
- Before account-sensitive GitHub actions, verify the active account and use the one the user specified. Ask if the intended account is unclear.

## 5. Close the task clearly

Report what changed, what was verified, and any remaining gap or blocker. Say the work is incomplete whenever a requested outcome remains unfinished.

## Agent skill packaging

The repository holds one skill, `delivering-tickets-be-demo`: edit it in `.agents/skills/` (Codex, Copilot) and copy the folder to `.claude/skills/` (Claude Code) in the same commit. Every other skill is global ([`global-skills.md`](global-skills.md), [ADR 0034](../canonical/adr/0034-global-third-party-skills.md)). `.claude/hooks/` is the source of the byte-identical `.codex/hooks/` copy: change both in the same commit. Native settings, hook registries, and file-scoped instructions keep their own formats; place cross-agent policy in `AGENTS.md` and the shared docs linked from it. Nothing checks these copies automatically, so compare them before committing (`diff -r`). User-global inventories under `.claude/skill-guide/` describe one machine's installation and are not project-wide availability guarantees.
