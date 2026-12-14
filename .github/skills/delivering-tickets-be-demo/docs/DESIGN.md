# Design: delivering-tickets v0.1.0

The agreed design of this skill, settled with the user in a grilling session on 2026-12-14. Terms: `GLOSSARY.md`. Hard-to-reverse decisions: `docs/adr/`. A new session continues from *Build order* below.

## Origin

Extracted from the single-project skill `delivering-saafe-tickets` (`e:\SMD\sh\test\saafehouse-fe\.claude\skills\delivering-saafe-tickets\`, 103 files: `SKILL.md`, `phases/`, `reference/`, `gotchas/`, `templates/`, `scripts/`). Read it as the model for every phase, reference, template and script; do not modify it. Strip everything Saafe-specific (`SPMD` keys, Next.js / antd / yarn / Jest paths, `src/app/[locale]/(protected)`, Confluence page ids, Windows-only gotchas) and read project values from `delivery.config.json` instead.

## Goals

- Deliver one ticket end to end (spec → push) in **any project**, with **Claude Code, Codex and GitHub Copilot**.
- Skill text is written in English. Every output to the user and every ticket document is written in the language set in the config (default `vi`); flow terms from `GLOSSARY.md` stay in English.

## Install (ADR 0002)

- Canonical folder: `~/.agents/skills/delivering-tickets/` (git repo, remote `https://github.com/LuongCongThanh/delivery-ticket`). Codex reads `~/.agents/skills/`; Copilot CLI reads `~/.agents/skills/` and `~/.copilot/skills/`.
- `install.mjs` creates a junction `~/.claude/skills/delivering-tickets` → canonical folder for Claude Code.
- Keep a plugin-ready layout so a later move to a marketplace (like `mattpocock/skills`) is packaging only.
- Invocation: `/delivering-tickets` (Claude Code, Copilot), `$delivering-tickets` (Codex). Arguments: `<ticket-url-or-key> [phase] [--lite|--full] [--onboard]`.
- Version in `SKILL.md` frontmatter; every change logged in `CHANGELOG.md`.

### Companion skills (`mattpocock-skills`)

Required, always the author's latest. **Installed one way for every agent: `npx skills`** (decided 2026-12-14; the user kept the existing copies). `install.mjs` detects `claude`, `codex`, `copilot` on PATH:

| Agent | Skills folder | Install (when no copy is visible) | Update |
| --- | --- | --- | --- |
| Claude Code | `~/.claude/skills/` | `npx -y skills add mattpocock/skills -g -a claude-code -y` | `npx -y skills update` (one run for all agents) |
| Codex | `~/.agents/skills/` | `… -a codex` | same |
| Copilot | `~/.agents/skills/` | `… -a github-copilot` | same |

A plugin copy of the collection next to the npx copies (`mattpocock-skills@…` in Claude Code, `~/.copilot/installed-plugins/mattpocock`, a Codex plugin) lists every skill twice: `install.mjs` prints `DUPLICATE` and the user removes the plugin. On this machine at step 5: duplicates in Claude Code and Copilot.

- README: run `/setup-matt-pocock-skills` once per repo; onboarding runs it when the repo is not set up, then reconciles its files with the onboarding checklist.
- Every run checks that the companion skills exist: `grilling`, `domain-modeling`, `tdd`, `code-review`, `diagnosing-bugs`, `codebase-design`, `prototype`, `writing-for-agents`, `research`, `pr`. A missing one → name it and stop the phase that needs it.
- `reference/companion-skills.md` maps skill → phase. After a plugin update, list new skills not in the map, propose a phase with a reason, and add only after the user approves.

## Core flow

```text
1 spec (bug: 1-bug) → 2 plan → ⛔G1 → 3 code (slices, TDD) → [test-real*] → 4 verify → 5 review (2 axes) → ⛔G2 → 6 ship → 7 done
any phase ──(ticket source changed)──→ respec ──⛔GΔ──→ reopened slices / phases
any phase ──(external dependency)──→ blocked
```

- `*` test-real exists only when the `real-api` capability is on.
- Dropped from the source skill: `1c recheck`, token metrics.
- `blocked-be` becomes `blocked` (any external dependency); its BE-specific parts belong to `real-api`.
- **Mode:** lite when ≤ 3 ACs, no new screen / route / user flow / endpoint, no data migration; otherwise full. `--lite` / `--full` overrides; phase 1 proposes, G1 confirms. Lite = spec with the plan in section 6 + report, one slice, no sub-agents; gates and review still apply.
- **Ticket sources:** Jira (MCP), GitHub issue (`gh`), or a markdown file / pasted text. Changes detected by hashing snapshots, so every source type works.
- **Gates** G1, GΔ, G2 as in the source skill; **checks** are scripts. Clear points as in the source skill.

## Capabilities (ADR 0001)

On only when onboarding detects what they need and the user approves. A disabled capability's files are never read and its scripts never run. Tool order: the project's own tool → the skill's generic script → off, with the reason in the config. Catalogue (write it as `reference/capabilities.md`, the only home of this table; each capability in `capabilities/<name>/CAPABILITY.md` + scripts):

| Capability | Replaces (source skill) | Detected by | Plugs into | When off |
| --- | --- | --- | --- | --- |
| `i18n` | `check-i18n-keys` | next-intl, i18next, vue-i18n, react-intl; `locales/`, `lang/`; `.po` | plan (new keys), verify (keys in every locale) | no key check |
| `boundaries` | `check-architecture`, `architecture-rules` | dependency-cruiser, eslint-plugin-boundaries, Nx tags, or `{from, forbid}` rules in config | verify, review | lint only |
| `scoped-typecheck` | `check-ticket-typecheck` | `typecheck` command (`tsc`, `mypy`, `go vet`, …) | verify: errors split into ticket-caused vs pre-existing | whole typecheck |
| `related-tests` | `incremental-test-selection` | jest `--findRelatedTests`, `vitest related`, pytest-testmon, or `foo.x` → `foo.test.x` naming | code (slice check runs related tests only) | full suite |
| `real-api` | `dev-state`, `real-api-schedule`, `reference/dev-seed`, phase test-real, BE blockers | `apiBaseUrl` for a dev / staging env + token from env or storage state | adds phase test-real; every mutation needs approval | no test-real |
| `api-contract` | `swagger-contract` | `openapi.json` / `swagger.json` file or URL | spec (snapshot contract), source check (contract change → respec) | contract not tracked |
| `doc-source:<kind>` | `confluence-*`, `snapshot-confluence`, `fetch-confluence-images` | Confluence / Notion / Google Docs links in the ticket + matching MCP | spec, source check, mockup download | ticket body only |
| `design-assets` | `find-iconsax`, `sample-px` | mockup PNG / Figma in the ticket; an SVG icon library | code: colours from mockups, icon match by geometry | none |
| `e2e` | E2E conventions, `attachStep`, `markAc` | Playwright, Cypress | plan (TC ids), code, verify, evidence | unit / component tests only |
| `a11y` | `expectNoA11yViolations` | `@axe-core/*` | e2e of screens the ticket touches | none |
| `visual` | screenshot snapshots | `toHaveScreenshot`, Chromatic, Percy | verify | none |
| `evidence-media` | images / video in `collect-evidence` | `e2e` on | evidence | **text-only evidence**: `INDEX.md` + logs |

## Onboarding (first run, or `--onboard`)

- Scan by `reference/onboarding-checklist.md`: agent instruction files (`CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `.claude/rules/`), glossary / ADRs (`GLOSSARY.md`, `CONTEXT.md`, `docs/adr/`), test docs (e.g. `docs/testing/`, `CONTRIBUTING.md`), project commands (`package.json` scripts, `scripts/`, `Makefile`, `pyproject.toml`, CI tasks), test / lint / e2e config, git conventions (husky, lefthook, commitlint, PR template), agent hooks, an existing retro folder, and every capability's detection signals.
- Classify each item as *exists, use* / *exists, needs adapting* / *missing, will create*. Create or edit only after the user approves the table.
- **Project scripts:** a project script that fits a flow step is used for that step (written to `projectScripts` in the config); otherwise the skill's own script is used. Destructive or environment-touching scripts (`seed`, `deploy`, `db:reset`) are never run without per-run permission.
- Result in `docs/delivery/onboarding.md` (committed), including the skill version used.
- Glossary: `GLOSSARY.md` (as `domain-modeling` expects); `glossaryPath` in the config when the project already has another file (e.g. `CONTEXT.md`).
- Agent instruction block: inside `<!-- delivering-tickets:start -->` / `<!-- delivering-tickets:end -->` in the instruction file of each agent listed in `agents`: which skill to use and how to invoke it, config path, state / docs paths, the adapter to read, "never edit `state.json` by hand; every phase change goes through the script". Re-onboarding rewrites only that block. A missing file is created only on approval.
- `agents` in the config defaults to the agents found on the machine; the user removes those not used.

## Agent support (ADR 0004)

| | Claude Code | Codex | Copilot CLI | Copilot in VS Code |
| --- | --- | --- | --- | --- |
| Personal skills | `~/.claude/skills/` | `~/.agents/skills/` (symlinks followed) | `~/.copilot/skills/`, `~/.agents/skills/` | `~/.copilot/skills/`; local sessions also `~/.claude/skills/`, `~/.agents/skills/` (may list the skill twice) |
| Instructions | `CLAUDE.md` | `AGENTS.md` | `AGENTS.md`, `.github/copilot-instructions.md` | same as CLI |
| Agent hooks | stable | `.codex/hooks.json`, experimental | not documented | not documented |
| Sub-agents | yes | yes (`.codex/agents/*.toml`) | custom agents | `context: fork` (experimental) |
| Question tool | yes | no | no | no |

- Skill text uses neutral actions; `reference/agents/{claude,codex,copilot}.md` map them to real tools. `start-run` detects the agent (environment, or `--agent`) and prints `READ reference/agents/<agent>.md`.
- No sub-agents → run that work in the main session, with a clear point after each slice.
- No question tool → ask a gate as numbered questions (Q1, Q2 … each with a recommended answer); answered only when every question has an answer.

## Guards and hooks (ADR 0003)

- Guards that must hold run as **git hooks** (`pre-commit`, `commit-msg`, `pre-push`): branch / commit conventions from the config, no force push, no push to protected branches, no focused / skipped tests (patterns from the config), no secrets staged. Installed through the project's hook manager (husky, lefthook, pre-commit) or `.git/hooks`.
- Agent-native hooks are extras: `verify-on-stop`, `track-edits`, Claude Code only (Codex `hooks.json` is experimental: not installed).
- `hook-templates/` holds the defaults; `install-hooks.mjs` copies chosen ones into the project, which then owns and edits them freely.
- A project hook that overlaps a default: compare both (what each does, which is better), recommend keep / merge / replace, and change nothing until the user approves.

## Config and folders in the project

| Path | Holds | Git |
| --- | --- | --- |
| `delivery.config.json` (repo root, with `$schema`) | commands (lint, typecheck, test, test-one-file, e2e, dev server), integration branch, branch / commit conventions, protected branches, `capabilities`, `projectScripts`, `agents`, `language: vi`, `retro.every: 7`, `evidence.media`, `glossaryPath`, `docs` (paths found at onboarding), paths | commit |
| `.delivery/<key>/` | state, source snapshots, short check logs | **commit** (ADR 0005) |
| `.delivery/retro-queue.md` | retro notes waiting for the next retro | commit |
| `docs/tickets/<KEY>/` | spec, plan, report | commit |
| `evidence/<KEY>/` | `INDEX.md` (AC → proof → result), short verify logs; screenshots / video only when `evidence.media: true`; latest run per test kept; a file > 5 MB asks before commit | commit |
| `docs/delivery/onboarding.md` | onboarding result | commit |
| `docs/delivery/gotchas/` | project lessons | commit |
| `docs/delivery/retro/` (or the project's existing retro folder) | `<YYYY-MM-DD>-retro-<n>.md` + `INDEX.md` | commit |

All paths are overridable in the config. State and snapshots never hold tokens or secrets.

## Retro (ADR 0006)

- **Every ticket** (phase done): 3–5 lines in `.delivery/retro-queue.md` — what went wrong, hook blocks, user corrections. No changes.
- **Every `retro.every` (default 7) done tickets:** full retro as a gate. Report `docs/delivery/retro/<date>-retro-<n>.md`: scope (tickets, dates); repeated mistakes with evidence; **improvements to the project** (gotchas, hooks, scripts, tests — files and reasons); **improvements to the skill** (files and reasons, committed in the skill repo with a CHANGELOG entry); rejected proposals with reasons (not proposed again); left for later. One line per retro in `INDEX.md`. Clear the queue afterwards.
- Lesson home: project-specific → project; true for every project → skill; unsure → project.

## Scripts

Node ≥ 18, ESM `.mjs`, each with a `node --test` test. Every script reads `delivery.config.json`; nothing calls `yarn`, `jest` or a path directly.

- **Core (port from the source skill):** `start-run`, `state-machine`, `transition-state`, `set-state`, `check-state`, `spec-decision`, `slice-gate`, `check-scope`, `check-ac-trace` (+ `test-rule-engine`, `check-test-design`, `test-design-trace`, `tc-ids`, `ac-types`, `ac-coverage`), `check-report`, `report-quality`, `check-ship`, `check-staged`, `source-fingerprint` + `check-source-fingerprint`, `collect-evidence`, `evidence-prune`, `ticket-docs`.
- **New:** `install.mjs`, `install-hooks.mjs`, `onboard.mjs`, a config loader with schema validation.
- **Capability scripts:** under `capabilities/<name>/`, generic versions of the replaced Saafe scripts.
- **Not ported:** `collect-ticket-metrics`, `ticket-metrics`.

## Build order

1. ✅ `GLOSSARY.md`, ADRs 0001–0006, `CHANGELOG.md` (2026-12-14).
2. ✅ `SKILL.md` + `phases/` + `reference/` + `templates/` (2026-12-14). Files they name that do not exist yet are built in steps 3–5: every script under `scripts/` (incl. `test-titles.mjs`), `config/delivery.config.schema.json`, `capabilities/*/CAPABILITY.md` and `capabilities/real-api/PHASE.md`, `hook-templates/`.
3. ✅ Core scripts + tests (2026-12-14): `npm test`, 86 pass. The default forbidden-test patterns (focused / skipped tests) are only compile-checked, because the Saafe guard hook blocked writing their literal fixtures from that workspace. Add a fixture test from this repo's own session.
4. ✅ Capabilities + `reference/capabilities.md` (2026-12-14): 12 `CAPABILITY.md`, `real-api/PHASE.md`, generic scripts for 8 of them; `npm test` 116 pass. Not ported: Saafe's TOTP login and multipart seeding (`dev-state`), now a project script named in `real-api.loginScript`; the slowed-video copy (ffmpeg).
5. ✅ Hook templates, `install.mjs`, `install-hooks.mjs`, `onboard.mjs`, config schema + validator (2026-12-14): `npm test` 149 pass, including real commits through the installed git hooks; the focused-test guard is tested with a custom marker pattern. Companions: `npx skills` only. Read-only runs on this machine: `install.mjs --check` (Claude Code link missing, 2 plugin duplicates, `retro` new in the collection) and `onboard.mjs --scan` on `saafehouse-fe` (matched the project; nothing written).
6. Pilot: one lite ticket in the user's own project (path and ticket to be given by the user), stopping before push.

Report each finished step to the user in one line. Commits in this repo: plain imperative subjects, no ticket key, no AI attribution; push only when the user asks.
