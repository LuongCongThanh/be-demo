# Global skills

The repository holds one skill of its own, `delivering-tickets-be-demo` (in `.agents/skills/` for Codex and Copilot, copied to `.claude/skills/` for Claude Code). Every third-party skill the repository relies on (named in its instructions, or kept for the work they cover) is installed **globally**, once per machine, and each agent finds it there by name when a session starts:

| Agent       | Reads global skills from                                                         |
| ----------- | -------------------------------------------------------------------------------- |
| Claude Code | `~/.claude/skills/`                                                              |
| Codex       | `~/.agents/skills/`                                                              |
| Copilot     | `~/.agents/skills/` (also `~/.copilot/skills/`), and in VS Code the same folders |

This file is the single list of those skills. See [ADR 0034](../canonical/adr/0034-global-third-party-skills.md) for why.

## Check and install

A skill named in `AGENTS.md`, `docs/agents/execution-workflow.md` or the overlay is missing from the agent's skill list → install it with the command for its source below, then ask the user to restart the session (agents load skills at start). Requires Node.js; `npx skills` links each skill into the folders of all three agents.

```bash
npx skills ls -g                      # what is installed
npx skills update -g                  # update every globally installed skill
```

| Source                           | Skills                                                                                                                                             | Install                                                                                                                                                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mattpocock/skills`              | `code-review`, `codebase-design`, `diagnosing-bugs`, `domain-modeling`, `grill-with-docs`, `grilling`, `implement`, `tdd`, `to-spec`, `to-tickets` | `npx skills add mattpocock/skills -g -s code-review -s codebase-design -s diagnosing-bugs -s domain-modeling -s grill-with-docs -s grilling -s implement -s tdd -s to-spec -s to-tickets -a claude-code codex github-copilot -y` |
| `sickn33/agentic-awesome-skills` | `finishing-a-development-branch`, `subagent-driven-development`, `systematic-debugging`, `verification-before-completion`                          | `npx skills add sickn33/agentic-awesome-skills -g -s finishing-a-development-branch -s subagent-driven-development -s systematic-debugging -s verification-before-completion -a claude-code codex github-copilot -y`             |
| `prisma/skills`                  | `prisma-cli`, `prisma-client-api`                                                                                                                  | `npx skills add prisma/skills -g -s prisma-cli -s prisma-client-api -a claude-code codex github-copilot -y`                                                                                                                      |
| `addyosmani/agent-skills`        | `api-and-interface-design`                                                                                                                         | `npx skills add addyosmani/agent-skills -g -s api-and-interface-design -a claude-code codex github-copilot -y`                                                                                                                   |
| `OWASP/secure-agent-playbook`    | `api-security-review`                                                                                                                              | `npx skills add OWASP/secure-agent-playbook -g -s api-security-review -a claude-code codex github-copilot -y`                                                                                                                    |
| `docker/skills`                  | `docker-compose-patterns`                                                                                                                          | `npx skills add docker/skills -g -s docker-compose-patterns -a claude-code codex github-copilot -y`                                                                                                                              |
| `github/awesome-copilot`         | `github-actions-hardening`                                                                                                                         | `npx skills add github/awesome-copilot -g -s github-actions-hardening -a claude-code codex github-copilot -y`                                                                                                                    |
| `Kadajett/agent-nestjs-skills`   | `nestjs-best-practices`                                                                                                                            | `npx skills add Kadajett/agent-nestjs-skills -g -s nestjs-best-practices -a claude-code codex github-copilot -y`                                                                                                                 |
| `supabase/agent-skills`          | `supabase-postgres-best-practices`                                                                                                                 | `npx skills add supabase/agent-skills -g -s supabase-postgres-best-practices -a claude-code codex github-copilot -y`                                                                                                             |
| `antfu/skills`                   | `vitest`                                                                                                                                           | `npx skills add antfu/skills -g -s vitest -a claude-code codex github-copilot -y`                                                                                                                                                |

The base skill `delivering-tickets` and its companions install with their own command, shown in the overlay `.agents/skills/delivering-tickets-be-demo/SKILL.md` (_Base_); `dt install --check` reports what is missing.

## Same name, several copies

A plugin can ship its own skill under a name in this list, shown with the plugin's prefix (`superpowers:systematic-debugging`, `agentic-awesome-skills:verification-before-completion`, `mattpocock-skills:tdd`). Use the unprefixed skill, installed from the source above; if only a prefixed copy exists, install the unprefixed one first. Never mix a competing family into a step the workflow already covers (for example Superpowers `writing-plans`, `executing-plans`, `test-driven-development`).

## Limits on what a skill may do

`prisma-cli`: run a Prisma command that writes to a database (`db execute`, `db push`, `db seed`, `migrate dev`, `migrate reset`, `migrate deploy`) only after the user approves that command in the current turn; Prisma's own consent check covers only the reset and data-loss flags. Read the connection string from neither `.env` nor the environment: to check that a database works, run `npx prisma migrate status` and read its result.

## Changing the list

Add, remove or move a skill → edit this file and every instruction that names it in the same change. Skills are not pinned: `npx skills update -g` takes the latest upstream version, so read a skill's changes when an update changes how a workflow behaves.
