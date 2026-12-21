# Claude Code Workflow

This is the Claude-specific entrypoint. Follow [`../execution-workflow.md`](../execution-workflow.md) for shared repository behavior.

## Load the right context

1. Follow root `CLAUDE.md` and `AGENTS.md`.
2. Read the applicable files in `.claude/rules/` and their full source documents under `docs/canonical/conventions/`.
3. Read the relevant task, acceptance criteria, business rules, architecture docs, and ADRs before changing behavior.

## Choose the workflow

- Choose the path in [`../execution-workflow.md`](../execution-workflow.md) §0: a feature, behavior change, or fix is a ticket delivered with `/delivering-tickets-be-demo <KEY>`; a PR for work without a ticket only when the user asks for it.
- For code review, follow the [repository review policy](../../../AGENTS.md#shared-ai-code-review) and keep the review read-only.
- Call global skills by their plain names (`tdd`, `grill-with-docs`, …) as listed in [`../global-skills.md`](../global-skills.md), not plugin copies such as `superpowers:systematic-debugging`.

## Use Claude controls accurately

- `.claude/skills/` holds the copy of `delivering-tickets-be-demo` from `.agents/skills/`; other skills come from `~/.claude/skills/`. `.claude/rules/` applies file-scoped conventions.
- `.claude/skill-guide/` is an inventory of this user's global Claude skills and MCP setup, not a guarantee that another machine or harness has those tools installed.
- `.claude/settings.json` registers hooks for specific tool events. Follow a blocking hook and report the blocker; do not bypass it to force completion.
- Hooks are not proof that unrelated checks passed and do not protect every file or every command path. Inspect the final diff yourself.
- Use the repository's npm scripts from `package.json`; report only checks that actually ran.

## Finish

Before reporting completion, compare the result to the request, inspect the diff for unexpected files or deletions, and state actual checks, gaps, and remaining work.
