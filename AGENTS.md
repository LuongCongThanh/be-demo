## Agent skills

### Git, worktree, commit, and PR preflight

Before `git commit`, `git push`, `git worktree`, or `gh pr create`, read:

- `CONTRIBUTING.md`
- `.github/pull_request_template.md`

### Execution workflow

For repository analysis, planning, implementation, documentation, Git, or GitHub tasks, follow [`docs/agents/execution-workflow.md`](docs/agents/execution-workflow.md). It is the source of truth for scope, preserving existing work, verification, and completion reports.

When using Codex, also follow [`docs/agents/workflows/codex.md`](docs/agents/workflows/codex.md). Other agents should follow their platform-specific workflow when one is configured.

### Natural-language skill routing and continuation

Apply this routing to ordinary prompts; the user does not need to type a slash command. If the user says “continue”, “tiếp tục đi”, “go on”, or similar, resume the latest active request at its first unfinished phase. Use the conversation and current worktree as state; do not restart completed phases or ask the user to repeat settled requirements.

- Unclear requirements or behavior → `grill-with-docs`.
- Implementing a feature, behavior change, or fix → a ticket delivered with `delivering-tickets-be-demo` (see _Ticket delivery_ below); with no ticket yet, write one with `to-tickets` first. The path choice, including the Quick path for small local changes, is in [`docs/agents/execution-workflow.md`](docs/agents/execution-workflow.md) §0.
- A refactor is requested → first preserve the existing behavior and classify its scope. A clear, local refactor takes the Quick path; a larger one is a ticket, with `tdd` when behavior or regression risk warrants it.
- A bug has an unclear technical root cause → `diagnosing-bugs`.
- A code review is requested → `code-review`, subject to the read-only policy below.
- An explicitly requested PR for work without a ticket → `docs/agents/execution-workflow.md` §0. “Continue” alone never authorizes GitHub writes.
- API authentication/authorization or OWASP API security review → `api-security-review` for read-only code/spec review. Active testing requires explicit authorization and a scoped, controlled test environment.
- Ambiguous domain terms, entity boundaries, or relationships → `domain-modeling`, with `docs/agents/domain.md` for this repository's layout.
- Designing or changing an HTTP endpoint contract, DTO shape, error format, pagination, or idempotency → `api-and-interface-design`. The repository's `api-rules.md` convention (see `docs/canonical/conventions`) wins where they differ.
- Apply `supabase-postgres-best-practices` through Prisma schema and migrations; its Supabase-only notes (RLS via `auth.uid()`, the dashboard) do not apply.
- `github-actions-hardening` reports findings; fixes wait for the user's approval. For fork-originated `pull_request` workflows, verify the repository's Actions fork-PR settings and effective token permissions.

Continue the current skill if its phase is still unresolved; otherwise select the next unfinished phase. Skip phases already completed, and skip the full pipeline for quick, well-specified work. If there is no active request, or multiple plausible requests to continue, ask one focused question. Every skill named here except `delivering-tickets-be-demo` is installed globally: [`docs/agents/global-skills.md`](docs/agents/global-skills.md) lists each with its source and install command. A named skill missing from the agent's skill list → install it from there and ask the user to restart the session; until then follow the equivalent repository workflow and do not claim the skill was invoked. When a plugin ships a copy with the same name (`superpowers:…`, `agentic-awesome-skills:…`), use the unprefixed skill. A skill with an entry under _Limits on what a skill may do_ in that file (`prisma-cli`) → follow that entry whenever you use the skill.

### Issue tracker

Work is tracked as local Markdown tasks in `docs/supporting/plan/` (not GitHub Issues). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/canonical/adr/` at the repo root. See `docs/agents/domain.md`.

### Conventions (coding style, config, error handling, API, schema)

Top-down index and reading order for all convention docs: `docs/canonical/conventions`.

### API conventions (NestJS)

Two docs: `api-rules.md` (flow for any API — CRUD or business/use-case — plus rules, Definition of Done, checklists) and `docs/supporting/guides/api-crud-walkthrough.md` (supporting, not rules: step-by-step CRUD code using a placeholder `Resource` entity, CLI appendix). Written for devs to read and write the code themselves, not as agent context for autogenerating code. See `docs/canonical/conventions`. Resource-specific business rules and real implementation status live in that resource's own plan doc (`docs/canonical/architecture/modules/<module>.md`), not in this convention doc.

### Config & environment conventions

Naming, required-vs-optional env vars, startup fail-fast validation (`src/config/env.validation.ts`), `.env.example` sync rule, and secrets handling. See `docs/canonical/conventions`.

### Coding style & naming conventions

File/class naming, folder structure per module, barrel files banned, `#src/*` import alias (Node subpath imports) for every import into `src/` — never relative, never `@src/*` (see the doc for why), `no-explicit-any` lint rule, when to split large files. See `docs/canonical/conventions`.

### Error handling & logging conventions

Global `AllExceptionsFilter` (`src/http/filters/all-exceptions.filter.ts`) unifying HttpException/Prisma/unexpected-error responses, log-level policy (log 5xx only, never 4xx), request-id tracing via `AsyncLocalStorage` + `AppLogger` (auto-injected into every existing `Logger` call site, no code changes needed at call sites). See `docs/canonical/conventions`.

### Prisma schema convention

Schema/migration/Prisma Client rules (naming & mapping, hand-written SQL migrations, safe schema changes, transactions & row locks, pagination, N+1, seeding, testing) in `docs/canonical/conventions/prisma-conventions.md`. Target schema itself lives in `docs/canonical/architecture/11-database.md`. See `docs/canonical/conventions`.

### Docs layout

Index: `docs/README.md`. Business requirements (`docs/canonical/business/`) take priority over `docs/canonical/architecture/`, `docs/canonical/architecture/11-database.md` and `docs/canonical/adr/` when they conflict.

## Agent configuration synchronization

Shared repository policy lives in this file and `docs/agents/` / `docs/canonical/conventions/`; platform files are entrypoints or adapters. Edit the shared source instead of duplicating a rule in a platform file.

- The only project skill is `delivering-tickets-be-demo`: `.agents/skills/` is its source (Codex and Copilot read it), copied byte-for-byte to `.claude/skills/` (Claude Code) in the same commit. Third-party skills are global, listed in [`docs/agents/global-skills.md`](docs/agents/global-skills.md); see [ADR 0034](docs/canonical/adr/0034-global-third-party-skills.md). No agent keeps a private copy of a workflow (for example a Claude `.claude/commands/` file).
- `.claude/hooks/` is the source of the byte-for-byte `.codex/hooks/` copy: change both in the same commit. Claude Code and Copilot in VS Code both run them from `.claude/settings.json`; Codex runs the copy from `.codex/hooks.json`. Do not add `.github/hooks/*.json` (Copilot would run every hook twice).
- `.claude/settings.json`, `.codex/config.toml`, hook registries, and `.github/instructions/` keep their native formats. Do not copy agent-specific permissions or settings such as `.claude/settings.local.json` between agents.
- Project MCP servers are the same for every agent, each in its native file: `.mcp.json` (Claude Code), `.codex/config.toml` (Codex), and `.vscode/mcp.json` (Copilot in VS Code). Add or remove a server in all three.
- File-scoped rules live in `.claude/rules/` (Claude Code `paths:`). Each scoped rule is also linked from a `.github/instructions/*.instructions.md` file (Copilot `applyTo`) and from the nested `AGENTS.md` for its directory (`src/`, `prisma/`, `test/`) for Codex; add or remove all three links together.
- Nothing checks these copies and links automatically: before committing, compare each pair you changed (`diff -r .agents/skills .claude/skills`, `diff -r .claude/hooks .codex/hooks`).

## Shared AI Code Review

Every code review, whether started by `/code-review` or by a request such as "review this PR", is read-only and follows [`docs/agents/code-review.md`](docs/agents/code-review.md): context to read, priorities, finding evidence and report format. That policy overrides a review skill where they conflict.

## Git Worktree Policy

Agents MUST NOT create, add, remove, or switch to a new Git worktree unless the user explicitly requests it or confirms after being asked. A request to create a separate branch or PR does not imply permission to create a worktree. Prefer the current checkout; if its state makes the task unsafe, explain the constraint and ask before isolating the work. Never remove an existing worktree unless the user explicitly requests removal.

## Git Commit Identity & AI Attribution Policy

Commits, PR titles and PR bodies credit the human contributor only: describe the change, keep the authorized human Git identity, and ask before committing when it is unclear. `scripts/git-policy.mjs` (commit-msg hook and CI) rejects AI tool names and attribution trailers.

# `src/` conventions

Codex entrypoint for file-scoped rules; the same rule files are applied by Claude Code (`.claude/rules/` `paths:`) and Copilot (`.github/instructions/` `applyTo`). Read the rules that match the files you change, then their canonical sources under `docs/canonical/conventions/`.

| Files                                                                                                                         | Rule                                                            |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Every `*.ts`                                                                                                                  | [coding style](./.claude/rules/coding-style.md)                 |
| Every `*.ts`                                                                                                                  | [config and environment](./.claude/rules/config-environment.md) |
| Every `*.ts`                                                                                                                  | [errors and logging](./.claude/rules/error-logging.md)          |
| `*.controller.ts`, `*.service.ts`, `*.dto.ts`, `*.module.ts`, `*.guard.ts`, `*.decorator.ts`, `http/`, `security/`, `main.ts` | [API conventions](./.claude/rules/api-conventions.md)           |
| `*.service.ts` (Prisma Client usage)                                                                                          | [Prisma](./.claude/rules/prisma-schema.md)                      |
| `src/modules/**`, `src/infrastructure/**/*.port.ts`                                                                           | [module architecture](./.claude/rules/module-architecture.md)   |

<!-- delivering-tickets:start -->

## Ticket delivery

- To deliver or resume a ticket, use the project skill `delivering-tickets-be-demo` (`.agents/skills/delivering-tickets-be-demo/`): `/delivering-tickets-be-demo <KEY>` (Claude Code, Copilot) or `$delivering-tickets-be-demo <KEY>` (Codex). It runs the shared `delivering-tickets` skill, installed globally in `~/.agents/skills/delivering-tickets/`, with be-demo's rules on top.
- Config: `delivery.config.json`. Ticket state: `.delivery/<key>/state.json`. Ticket docs: `.delivery/tickets/<KEY>/`. Evidence: `.delivery/evidence/<KEY>/`. Project lessons: `.delivery/gotchas/`.
- Phase changes go through `dt transition-state` and other state fields through `dt set-state`; `dt start-run` prints the `dt` path to use.
- The shared skill's adapter for this agent: `reference/agents/<agent>.md` (claude, codex, copilot) inside its folder.

<!-- delivering-tickets:end -->
