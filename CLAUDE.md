# Claude Code Instructions

Follow root [`AGENTS.md`](AGENTS.md) for repository conventions, task execution, code review, Git, and GitHub operations. For Claude-specific tool, command, and hook behavior, follow [`docs/agents/workflows/claude.md`](docs/agents/workflows/claude.md).

## Triage labels

Use `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix` as the canonical triage state labels. See [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).

## Agent configuration

Follow the [shared agent configuration synchronization policy](AGENTS.md#agent-configuration-synchronization). Copy an edit of `.agents/skills/delivering-tickets-be-demo/` or `.claude/hooks/` to its other copy in the same commit; keep Claude settings in their native format. Third-party skills are installed globally from [`docs/agents/global-skills.md`](docs/agents/global-skills.md).
