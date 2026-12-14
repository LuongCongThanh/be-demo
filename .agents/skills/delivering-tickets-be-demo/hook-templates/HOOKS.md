# Hook templates

Defaults that `scripts/install-hooks.mjs` copies into a project (`paths.hooks`, default `.delivery/hooks/`). From then on the project owns the copies: a copy that differs from its template is never overwritten, only reported (`KEEP`). Why git hooks carry the guards: ADR 0003.

## Git hooks (`git/`): guards for every committer

Self-contained: they read `delivery.config.json` and import nothing from the skill, so they hold for people without the skill installed. `rules.mjs` repeats the skill's defaults (a test keeps them equal).

| Hook | Blocks | Config |
| --- | --- | --- |
| `commit-msg.mjs` | a subject not matching `git.commitFormat` (`<KEY>` = `git.keyPattern`); AI tool names or attribution in the message | `git.commitFormat`, `git.keyPattern`, `git.exemptSubjectPattern`, `guards.attributionPatterns` (`[]` = off) |
| `pre-commit.mjs` | staged secret files, generated output, focused / skipped tests | `guards.secretPaths`, `guards.generatedPaths`, `guards.forbiddenTestPatterns`, `testFilePattern` |
| `pre-push.mjs` | a push to a protected branch, a force push, a new branch whose name breaks `git.branchPattern` | `git.protectedBranches`, `git.branchPattern` |

Wiring, by the project's hook manager:

- **husky** (`.husky/`): `.husky/<hook>` calls `node "<paths.hooks>/git/<hook>.mjs"`; an existing `.husky/<hook>` is an overlap: compared first, appended to only with `--merge`.
- **lefthook**, **pre-commit**: their config is edited by hand after approval; `install-hooks` prints the snippet (`MANUAL`).
- **none**: `core.hooksPath` or `.git/hooks/`, which git does not commit: each clone runs `install-hooks.mjs --write` again.

`config.guards.gitHooks` lists the hooks the project takes from the skill; a hook left out is covered by the project's own (decided at onboarding).

## Agent hooks (`claude/`): conveniences, Claude Code only

| Hook | Event | Does |
| --- | --- | --- |
| `track-edits.mjs` | `PostToolUse` `Edit\|Write\|MultiEdit` | remembers the files the agent edited (OS temp folder, per session) |
| `verify-on-stop.mjs` | `Stop` | runs `commands.lintFiles` on those files and `commands.testFiles` on their own tests; red → exit 2, the agent keeps working (one extra round at most) |
| `edited-files.mjs` | — | shared by the two above |

Added to `.claude/settings.json` next to the project's settings; an event that already runs a project hook is an overlap (compare, then `--merge`). Codex and Copilot get no agent hooks: `--agent-hooks codex` prints `SKIP`.
