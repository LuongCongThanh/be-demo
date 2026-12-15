# Rules (all phases)

## Scope

- **Scope = the ACs + what the user asks.** Change code only where an AC or the ticket's API contract requires it. A mockup shows how an AC looks; a mockup element with no AC is a G1 question. Lines that render or trigger an AC's outcome are the ticket's, old or new, and so are lint / type errors on lines the ticket changes. Other pre-existing issues go to the report.
- **The user can widen scope.** A change the user asks for is done: record it in `state.userRequested` and the report section *Requested changes*, test it like an AC change, and keep it through review.
- **Plan = the file list.** A file the ticket needs but the plan does not name → add it to its AC's plan row first. `check-scope.mjs` flags changed files that are neither planned, user-requested nor ticket plumbing (tests of planned files, ticket docs, `.delivery/<key>/`, `evidence/<KEY>/`, glossary, ADRs).
- **Shared code** (the config's `sharedPaths`: code other features import) changes only with G1 approval, keeps the old behaviour as the default, and runs its consumers' tests.

## One home per kind of knowledge

| Knowledge | Home |
| --- | --- |
| Ticket decisions | spec section 5 (`spec-decision.mjs`) |
| Long-lived decisions | ADR in the project's ADR folder, via `domain-modeling` |
| Domain terms | the project glossary (`glossaryPath`, default `GLOSSARY.md`) |
| How to build | plan (lite: spec section 6) |
| Results | report (latest result per section, overwritten) |
| Project traps | `docs/delivery/gotchas/` (config `paths.gotchas`) |
| Machine-checkable rules | a test, script, lint rule or guard |

## Docs

- `docs/tickets/<KEY>/<KEY>-{spec,plan,report}.md` from `templates/` (lite: no plan), in the config's `language`, concise, never a translation of the ticket. Size caps, counted in characters (not bytes, so Vietnamese text is not inflated): spec ≤ 8192, plan ≤ 8192, report ≤ 10240 (`check-report.mjs` and `check-ac-trace.mjs` fail above them).
- When they apply: `<KEY>-gap.md` (questions for the product owner, design or another team; written in the language those readers use), `<KEY>-ui-gap.md` (mockup vs built, capability `design-assets`).
- Commit messages follow the project's convention (config `git.commitFormat`), in English unless the config says otherwise.

## Talking to the user

- Every message (gates, *needs user*, summaries) in the config's `language`. Keep `GLOSSARY.md` terms, ids, file names and commands as they are.
- An id the user did not write gets its meaning beside it: `TC-LOGIN-003 (khóa tài khoản sau 5 lần sai)`, `AC03 (lọc theo ngày)`.

## Tests

Invoking this skill is the request to run tests, in phases 3–5, and only for the code the ticket edits:

- Unit / component tests: the files `slice-gate.mjs` selects (capability `related-tests`, or the project's naming rule). No folder or module sweep, no coverage run unless the user asks.
- E2E (capability `e2e`): the ticket's changed specs; real-API tests (capability `real-api`): the TCs of its ACs.
- A red test outside the ticket's ACs is pre-existing once proven red on HEAD (`phases/3-code.md` → *Inside a slice*): one report line, then move on.
- Never weaken or delete an assertion to make a test pass. Source wrong → fix the source; test outdated → update it and say why in the report.
- Never add a focused or skipped test (`.only`, `.skip`, `xit`, the patterns in config `guards.forbiddenTestPatterns`).

## Blockers

An external dependency (backend defect, missing data, another team's work, an unavailable service) that stops an AC → `reference/blocker.md`.

## Token economy

Every request re-sends the whole context, so a turn late in a session costs several times one at its start.

- State fields: `set-state.mjs --key <KEY> --set <path>=<value> --push <path>=<value>`, several in one call; it writes atomically and undoes a write that breaks `check-state.mjs`. Phases: `transition-state.mjs`. Decisions: `spec-decision.mjs`. Markdown docs: the agent's file-edit tool (inline shell strings lose backticks and backslashes).
- Long output goes to a log file under `.delivery/<key>/logs/` and only its summary is printed; run commands as the phase files write them. Pass → summary line; fail → the failing block, then more of the log with a search or a ranged read.
- Logs under `.delivery/<key>/` are committed: keep them short (summaries, failing blocks), never full raw output.
- Keep tokens, secrets, `.env` values and full JSON payloads out of output, state and logs.

## Project files the flow reads

The config's `docs` block (written at onboarding) names the project's own instructions: agent instruction files, coding standards, test playbook, naming conventions, E2E conventions. A phase that says "the project's standards" reads exactly those files, nothing guessed.
