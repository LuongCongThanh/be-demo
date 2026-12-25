# Changelog

All changes to this skill. Versions follow semver; the `version` in `SKILL.md` frontmatter matches the latest entry.

## 0.4.1

### Added: spec and plan rules from retro 8

- *Open PRs of the ticket*: the spec phase looks for an open PR of the same ticket first. Ticket 32 found PR #359 from another machine only after its spec.
- *Plan rules by change*: a traceability row's test checks the row's scenario as written, and its `PASS` cell waits for the closing commit (127 missed a scenario of BR-ORD-04; 128 left `TODO-SHA`).
- *Plan rules by change*: a change to the outbox queue or the worker's modules lists the outbox and worker e2e specs. Ticket 128 broke TC-OBX-014, seen only in the full e2e run; ticket 32's worker failed to start three times.

## 0.4.0

### Changed: runs on delivering-tickets 0.6.3

- Needs the base skill 0.6.3 or newer; an older base is updated with `dt update`, and the run stops until it is started again.
- Removed *Test design (plan)*: the base's plan phase now reads the project gotchas before writing `test-design.json`, and `.delivery/gotchas/test-design.md` keeps the be-demo layer mapping for supertest e2e specs.
- Removed *Evidence map (plan)*: the base's `collect-evidence` now matches a `[TC-…]` id anywhere in a title, so maps keyed by TC id work with titles that start with the rule code.

## 0.3.1

### Added: plan and code rules from retro 7

- *Plan rules by change*: a table from each kind of change a plan makes (table, module edge, test, traceability row, API errors, metric) to the rule it must name. Review found one missing on tickets 55, 86, 88, 112, 125 and 126.
- *Evidence map*: while the base is older than 0.6.3, keys are full test titles from the runner's JSON. The base read the id only at the start of a title, which here holds the rule code, so TC-keyed maps collected 0 rows on nine tickets.
- *Path rules*: the code phase reads the `.claude/rules/` files matching each new path before writing it (125).

## 0.3.0

### Changed: runs on delivering-tickets 0.6.0

- Needs the base skill 0.6.0 or newer. The base now splits the old last phase into `ship` (the ticket commit) and `publish` (retro, push, PR and CI), and stops at the saved delivery target; `publish` joins the argument hint.
- Rules name the base phase (spec, plan, code, review, ship, publish) instead of its number, so a renumbered base keeps them in place. The PR, the closing commit of `ticket-flow.md` step 9 and the commit rules sit in `ship` and `publish`.
- The PR step follows CI: the base's *Monitor* takes the PR to `ready-to-merge` and repairs failures the ticket caused. `git-flow.md` §3 now says the same for ticket delivery, reversing the 0.2.6 note that left "watch the checks" out. Merge still waits for the user to name the PR.

## 0.2.6

### Changed: third-party skills come from the global install

- The companions and the other third-party skills are no longer vendored: `docs/agents/global-skills.md` lists them with the install command, and a missing one is installed from there.
- The mirrors are copied by hand: edit under `.agents/skills/`, copy to `.claude/skills/` in the same commit. `.github/skills/`, `agents:sync` and `agents:check` are gone, and so is the `script:agents` rule of *Verification by path*.

### Added: a PR step taken over from the removed `ship` flow

- `gh auth status` before the first GitHub write. The rest of `ship` was already in the base phases 4–7 and `git-flow.md`; its "watch the checks" step is left out, since `git-flow.md` §3 has the agent stop after opening the PR.

## 0.2.5

### Added: verification by changed paths

- Config `gate.verification` turns three "only when" notes into path rules: `tooling-tests` for `scripts/` and `.husky/`, `agents` for skills and agent config, `e2e-contract-report` for controllers and DTOs. Each runs and is required only when its paths change (base 0.4.1 or newer; this skill already needs 0.5.0).

## 0.2.4

### Added: phase 2 reads the test-design gotcha (retro 6)

- Phase 2 reads `.delivery/gotchas/test-design.md` before writing `test-design.json`. `check-test-design` rejected the test table on tickets 79, 80 and 122 because supertest e2e specs are the `service-contract` layer and the `business-rule` trait needs a `unit` layer; the base reads gotchas only from phase 3 on.

## 0.2.3

### Changed: runs on delivering-tickets 0.5.0

- Needs the base skill 0.5.0 or newer. The latest base adds project-script verification at gates, required verification previews and full outcomes, role-restricted delegation, and cross-agent handoff checks.

## 0.2.2

### Changed: rules already in the project docs are pointed to, not repeated

- Commit and branch: read `docs/agents/git-flow.md` before the first commit of phase 6; it governs the branch name, commit subject, AI attribution, rebase and push (the subject's language comes from config `git.commitLanguage`). This file keeps only what the base needs on top: the ticket number at the end of the subject, and the slice check rerun after `git-flow.md` §3's rebase, which comes before opening the PR. The push-rejected line is gone; config `git.pushRejected` carries it.
- PR: the body and its check follow `docs/agents/git-flow.md` §6 instead of a copy of its command; the base branch comes from config `git.baseBranch`.
- "This file wins" is said once, in the opening.
- Config `docs.openapi` is removed: neither the base (capability `api-contract` is off) nor this file read it. The contract diff is checked by the `openapi-version` workflow; `projectScripts` `swagger` and `e2e-contract-report` check its completeness and test coverage.

## 0.2.1

### Changed: runs on delivering-tickets 0.2.2

- Needs the base skill 0.2.2 or newer. Config `paths.overlay` names this file, so the base's `start-run` tells the agent to read it in every phase, also when the base skill was started directly. `start-run` also prints `DOCS` lines for the project docs each phase reads (`docs.standards`, `docs.testing`, `docs.domain`, `docs.ticketFlow`, `docs.prTemplate`).
- A rejected push in phase 7 rebases through config `git.pushRejected: "rebase"` instead of a rule in this file.
- Phase 1 and phase 6 read the ticket file the way `docs/agents/issue-tracker.md` describes. While a ticket is delivered, the base's phases replace `docs/agents/execution-workflow.md`.
- Config `commands.testExclude` and `commands.e2eExclude` leave out the tests the user accepted red (`state.acceptedRedTests`); before, an accepted red unit test still failed the slice check.
- From base 0.2.2: `slice-gate --label verify` / `review-rN` is red when a changed spec under `test/` holds a test id from the plan's E2E or Visual column and was not passed with `--specs`. Pass every changed spec.

## 0.2.0

### Changed: a be-demo overlay on the shared skill

- The skill no longer carries its own copy of the flow. It runs the shared `delivering-tickets` skill (0.2.0 or newer, installed globally with its `dt` executable) and adds only be-demo's rules: ticket files and R15, the worktree policy, the code-review policy, Conventional Commit subjects of at most 90 characters ending with the ticket number, rebase onto `dev` and `--force-with-lease`, the PR title type and body check, the Husky guards, and the local database.
- Every `.mjs` script, `package.json`, the templates, phases, references and install scripts are gone; the base provides them, and `dt update` updates them. The 0.1.1 and 0.1.2 changes below are part of the base since its 0.1.1 and 0.2.0 releases.
- Retro lessons are sorted three ways: project traps to `.delivery/gotchas/`, be-demo rules to this skill, flow flaws to the shared skill's repository.

## 0.1.2

### Changed

- `phases/6-ship.md`: with `git.flow: "pr"`, close the ticket in its own PR right after the PR gets a number, following config `docs.ticketFlow` (retro 4: ticket 101 was closed by a separate PR, ticket 107 stayed open after merge).

## 0.1.1

### Changed

- `slice-gate.mjs`: `--specs` always runs `commands.e2eSpecs` when it is set (capability `e2e` governs only Playwright evidence); a changed spec file that cannot run makes `tests` RED instead of SKIP.
- `collect-evidence.mjs`: reads Vitest JSON next to Playwright JSON (auto-detected); a test id may be followed by a space or `(`.
- `check-ship.mjs`: the ticket's commits are also found by the key in the subject, so a sha amended away in phase 7 is no longer FAIL; `state.commits` is informational.
- `start-run.mjs`: prints `READ <file>` for each project gotchas file in the code, verify and review phases.
- `check-scope.mjs`: the ticket's markdown source file is plumbing.
- `templates/commit-msg.md`: body lines wrap at 100 characters.
- Doc size caps (`docLimits`) count characters, not bytes; messages say `chars`.

## Unreleased

### Added

- `README.md`: global install, update and uninstall for Claude Code, Codex and Copilot.
- `install.sh` (macOS, Linux, Git Bash) and `install.ps1` (Windows): one-command install, global or `--project` / `-Project`; rerunning updates the clone.
- `scripts/install.mjs --project [--dir <root>]`: links under the project and installs missing companions there (no `-g`); notes skill folders that are not git-ignored.
- `GLOSSARY.md`: the flow's fixed terms.
- ADRs 0001–0006: core flow plus capabilities, one source folder for three agents, guards as git hooks, agent-neutral text with adapters, committed ticket state, lessons split between project and skill.
- `docs/DESIGN.md`: the agreed design and build order.
- `SKILL.md`; phases `1-spec`, `1-bug`, `respec`, `2-plan`, `3-code`, `4-verify`, `5-review`, `6-ship`, `7-done`.
- `reference/`: rules, state, resume, source-check, sub-agent, blocker, test-design, companion-skills, retro, capabilities, onboarding, onboarding-checklist, agent adapters for Claude Code, Codex and Copilot.
- `templates/`: spec, plan, report, commit-msg, gap, external-request, retro, onboarding, agent-block.
- `scripts/` (Node ≥ 18, no dependencies): `start-run`, `state-machine`, `transition-state`, `set-state`, `check-state`, `spec-decision`, `slice-gate`, `check-scope`, `check-ac-trace`, `test-rule-engine`, `check-test-design`, `test-design-trace`, `tc-ids`, `ac-types`, `ac-coverage`, `test-titles`, `check-report`, `report-quality`, `check-ship`, `check-staged`, `source-fingerprint`, `check-source-fingerprint`, `collect-evidence`, `evidence-prune`; shared helpers in `scripts/lib/` (config, git, markdown, state I/O, agent detection, companion-skill check, test fixtures).
- `capabilities/`: `CAPABILITY.md` for all 12 capabilities, `real-api/PHASE.md` (phase test-real), and generic scripts: `check-i18n-keys`, `check-boundaries`, `scoped-typecheck`, `related-tests`, `api` + `check-schedule` (real-api), `check-contract`, `save-snapshot` (doc-source), `sample-px` + `match-icon` with a dependency-free PNG decoder (design-assets); Playwright `evidence.helpers.ts` template (e2e).
- `scripts/lib/imports.mjs` (import specifiers for JS / TS / Python), `ticketBase()` in `scripts/lib/git.mjs`; `slice-gate.mjs` fills `{skill}` in config commands.
- `config/delivery.config.schema.json` and `scripts/lib/schema.mjs` (dependency-free validator); `start-run` prints `CONFIG INVALID` lines. New config fields: `git.keyPattern`, `git.exemptSubjectPattern`, `guards.attributionPatterns`, `guards.gitHooks`, `paths.hooks`, `paths.onboarding`, `devUrl`.
- `hook-templates/` (+ `HOOKS.md`): self-contained git hooks `commit-msg`, `pre-commit`, `pre-push` reading `delivery.config.json`; Claude Code hooks `track-edits`, `verify-on-stop`.
- `scripts/install-hooks.mjs`: plan by default, `--write`, `--merge`; wires husky or plain git hooks, prints snippets for lefthook / pre-commit, adds Claude Code hooks to `.claude/settings.json`; never overwrites a project-owned copy.
- `scripts/install.mjs`: `--check`, plan, `--apply`, `--companions`; links the skill for Claude Code, installs / updates the companion collection with `npx skills`, reports plugin duplicates and collection skills not yet reviewed.
- `scripts/onboard.mjs`: `--scan` (checklist, package scripts, capability signals, git conventions, hooks, `.gitignore`, instruction blocks), `--write-blocks [--create]`, `--verify`.
- `reference/companion-skills.md`: `setup-matt-pocock-skills` (onboarding), `retro` (retro gate; read, since it is user-invoked only; approved 2026-12-14) and a *Reviewed, not used* list.
- Script tests: `npm test` (`node --test`, scripts and capabilities), 149 tests.

### Changed

- Companion skills are installed with `npx skills` for every agent; agent adapters invoke them by their bare name. Codex gets no agent hooks.
- `templates/agent-block.md` uses `{placeholders}` filled by `onboard.mjs --write-blocks`.

### Fixed

- `check-report.mjs`: the header's `Results` row was never found (blank column titles), and a section 7 code block holding only its language tag passed.
- `api.mjs` (real-api): a role's own token source now wins over the default `auth.tokenEnv`.
