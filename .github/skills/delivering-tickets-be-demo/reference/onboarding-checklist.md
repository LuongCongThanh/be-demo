# Onboarding checklist

What `onboard.mjs --scan` looks for. Each row: where to look, what decides *use / adapt / create*, and where the result goes in `delivery.config.json`.

## Agent instructions

| Item | Look for | Result |
| --- | --- | --- |
| Claude Code instructions | `CLAUDE.md`, `CLAUDE.local.md`, `.claude/rules/*.md` | `docs.instructions`; instruction block target |
| Codex / generic instructions | `AGENTS.md` (root and nested) | `docs.instructions`; instruction block target |
| Copilot instructions | `.github/copilot-instructions.md`, `.github/instructions/*.instructions.md` | `docs.instructions`; instruction block target |
| Agent settings and hooks | `.claude/settings.json`, `.claude/hooks/`, `.codex/hooks.json`, `.codex/config.toml`, `.github/hooks/` | hook comparison |
| Installed skills | `.claude/skills/`, `.agents/skills/`, `.github/skills/` | a project copy of this skill or of a companion → warn about duplicates |

## Domain and decisions

| Item | Look for | Result |
| --- | --- | --- |
| Glossary | `GLOSSARY.md`, `GLOSSARY-MAP.md`, `CONTEXT.md`, `docs/glossary*` | `glossaryPath` |
| ADRs | `docs/adr/`, `docs/decisions/`, `adr/` | `paths.adr` |
| Product / domain docs | `docs/`, `README.md` sections on domain | `docs.domain` (pointers only) |

## Standards and tests

| Item | Look for | Result |
| --- | --- | --- |
| Coding standards | `CONTRIBUTING.md`, `docs/*convention*`, `docs/*standard*`, `.claude/rules/`, `.editorconfig` | `docs.standards` |
| Naming / structure | `docs/*naming*`, `docs/*structure*` | `docs.standards` |
| Test docs | `docs/testing/`, `docs/*test*`, `TESTING.md`, a test playbook | `docs.testing` |
| E2E conventions | `e2e/CONVENTIONS.md`, `e2e/README.md`, `cypress/README.md` | `docs.e2e` |
| Test runner | `jest.config.*`, `vitest.config.*`, `pytest.ini`, `pyproject.toml [tool.pytest]`, `go.mod` | `commands.test`, `commands.testFiles`, test file pattern |
| E2E runner | `playwright.config.*`, `cypress.config.*` | capability `e2e`, `commands.e2e` |
| Lint / format | `eslint.config.*`, `.eslintrc*`, `biome.json`, `ruff.toml`, `.prettierrc*` | `commands.lint`, `commands.format` |
| Typecheck | `tsconfig*.json`, `mypy.ini`, `pyrightconfig.json` | `commands.typecheck`, capability `scoped-typecheck` |
| Coverage rules | thresholds in the runner config | `docs.testing` note (the flow never edits them) |

## Commands and scripts

| Item | Look for | Result |
| --- | --- | --- |
| Package manager | lockfile: `yarn.lock`, `pnpm-lock.yaml`, `package-lock.json`, `bun.lockb`, `poetry.lock`, `uv.lock` | `commands.install`, the runner prefix |
| Project scripts | `package.json` scripts, `scripts/`, `Makefile`, `justfile`, `Taskfile.yml`, `pyproject.toml` scripts | `commands`, `projectScripts`, *reference only* list |
| Dev server | `dev` / `start` scripts, ports in config | `commands.dev`, `devUrl` |
| CI | `.github/workflows/`, `.gitlab-ci.yml`, `azure-pipelines.yml` | which checks CI runs (to mirror, never to trigger) |

## Git conventions

| Item | Look for | Result |
| --- | --- | --- |
| Hook manager | `.husky/`, `lefthook.yml`, `.pre-commit-config.yaml`, `.git/hooks/` (non-sample) | guard install target, hook comparison |
| Commit format | commitlint config, an existing commit-msg hook, the last 30 commit subjects | `git.commitFormat` |
| Branch naming | a branch rule in hooks or docs, existing branch names | `git.branchPattern` |
| Base and protected branches | default branch, branch rules in hooks / docs | `git.baseBranch`, `git.protectedBranches`, `git.environments` |
| PR flow | `.github/PULL_REQUEST_TEMPLATE.md`, a PR-only rule | `git.flow` (`push` / `pr`), `docs.prTemplate` |

## Tickets and sources

| Item | Look for | Result |
| --- | --- | --- |
| Tracker | ticket keys in commit subjects and branch names; `.mcp.json` servers (Atlassian, GitHub, Linear) ; `gh auth status` | default source `kind` |
| Linked documents | `.mcp.json` servers for Confluence / Notion / Google Docs | capability `doc-source:<kind>` |
| API contract | `openapi.*`, `swagger.*`, a contract URL in env or docs | capability `api-contract` |
| Shared environment | `.env*` keys naming an API base URL (names only, never values), storage-state files | capability `real-api` |

## Delivery folders

| Item | Look for | Result |
| --- | --- | --- |
| Ticket docs | `docs/tickets/`, `docs/reports/`, `docs/specs/` | `paths.tickets` (reuse an existing folder) |
| Evidence | `evidence/` | `paths.evidence` |
| Retro | `docs/retro*/`, `docs/retrospectives/`, `retro/` | `paths.retro` |
| Gotchas | `docs/gotchas/`, `docs/delivery/gotchas/`, a skill's `gotchas/` | `paths.gotchas` |
| Ignore rules | `.gitignore` entries for `.delivery/`, `evidence/`, `docs/tickets/` | must not ignore them (ADR 0005) → propose removing such an entry |

## Capability signals

Every *Detected by* cell of `reference/capabilities.md`.
