# Phase 6 — commit to the integration branch

Only after G2 is approved. Read the project gotchas about hooks and git, if any.

**Git.** The skill commits only to the integration branch (`state.branch`), with the subject format of config `git.commitFormat` (default `<KEY>: <imperative description>`). Two push modes, stored in `state.pushMode` at G1:

- **`one-commit`** (default): this phase creates the ticket commit; phase 7 amends the retro note and final report edits into it while unpushed, then pushes.
- **`each`**: push every ticket commit right after it is created; later changes are new ticket commits, pushed the same way.

Config `git.flow: "pr"` → after the push, open or update a pull request into `git.baseBranch` with the `pr` companion skill writing the body (the project's PR template, when onboarding found one). Otherwise the flow ends at the push. Once the PR has a number, **close the ticket in that same PR** when config `docs.ticketFlow` names the project's closing step (status, PR number, results section, move to the done folder, links, plan table, test traceability): one more commit `docs(plan): close ticket <KEY>` on the same branch, pushed before watching CI. A PR that delivers only part of the ticket leaves it open and says so in the PR body. A guard bypass is a command the user runs, never the agent.

0. **Source check** (SKILL.md → *Source check*). A change since G2 → respec.
1. **State and branch.** `check-state.mjs --key <KEY> --expect-phase ship` is green and `git branch --show-current` is `state.branch`; otherwise stop and fix the state or ask about the branch.
2. **Finalise the report** before staging (later changes reach it only by amending in phase 7): summary, per-AC results, evidence, open external requests, shared-environment data left behind (`state.devRecords`). The sha lives in `state.commits`, not the report. Then:

   ```bash
   node <skill>/scripts/check-ac-trace.mjs --key <KEY>
   node <skill>/scripts/check-report.mjs --key <KEY>
   ```
3. **Stage** the ticket's code, tests, E2E files, visual baselines, locale files, the docs `docs/tickets/<KEY>/`, the state `.delivery/<key>/` and the evidence `evidence/<KEY>/`, by explicit path:

   ```bash
   git add -- <explicit paths>
   node <skill>/scripts/check-staged.mjs --key <KEY>
   ```

   It fails while a secret (`.env*`, auth storage, a token-shaped string in `.delivery/` or `evidence/`), a generated report folder from config `guards.generatedPaths`, or a file over `evidence.maxFileMB` not approved at G2 is staged; unstage it before going on.
4. **Commit** with the message from `templates/commit-msg.md`: `git commit -F .delivery/<key>/commit-msg.txt` (a long pre-commit hook → run it in the background when the agent can, and wait). Hook red:
   - on the ticket's files → read only the failing block, fix, re-stage, commit again;
   - only on files outside the ticket (the case G2 decided) → the bypass is the user's own command: print it alone in a fenced block and wait until the user has run it; record `"note": "hook bypassed by the user: <reason>"` on that commit.
5. Record the sha in `state.commits` (`{ "sha", "date", "note"? }`); it is informational, written once before the phase 7 amend and not re-written after (`check-ship.mjs` finds the ticket's commits by the key in the subject too). `pushMode = each` → `check-ship.mjs --key <KEY>`, then `git push origin <branch>` (and the PR step when `git.flow` is `pr`). Then `transition-state.mjs --key <KEY> --to done --next "phase 7: retro note, then push" --reason "ticket commit created"`.

## Done when

- One ticket commit on `state.branch` holds the finalised report, the state and the evidence, and no secret or generated file (`check-staged.mjs` passed); `one-commit`: not pushed yet; `each`: on origin.
- Its sha is in `state.commits` and `phase` is `done`.
