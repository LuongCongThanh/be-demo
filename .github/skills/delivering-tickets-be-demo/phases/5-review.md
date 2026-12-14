# Phase 5 — two-axis review + fix loop

Goal: the code **and the tests** are right and follow the ACs. Mandatory in every mode.

1. **Mechanical checks first** (cheaper than a reviewer, and the reviewer gets their output):

   ```bash
   node <skill>/scripts/check-state.mjs --key <KEY>
   node <skill>/scripts/check-test-design.mjs --key <KEY>
   node <skill>/scripts/check-ac-trace.mjs --key <KEY>
   node <skill>/scripts/check-scope.mjs --key <KEY>
   ```

   Plus the review-time check of every enabled capability that has one (`boundaries`, `i18n`; `reference/capabilities.md`). A failure → fix it before the review (missing test → write it; TC id typo → fix plan or title; unplanned file → add it to the plan if an AC needs it, else revert; doc over its size cap → cut repetition).
2. **Diff.** `<base>` = `HEAD`, or `<first sha in state.commits>~1` when ticket code is already committed. Run `git add -N -- <new ticket files>` so untracked files appear. Each axis gets only the part it judges:

   ```bash
   # Standards: code and tests the ticket wrote (no ticket docs, evidence, state, snapshots)
   git diff <base> -U1 -- . ':!evidence' ':!.delivery' ':!docs/tickets' <config review.excludeStandards> > .delivery/<key>/logs/review-standards.diff
   # Spec: production code only; tests reach it as titles grouped by file
   git diff <base> -- <config review.sourcePaths> <config review.excludeTests> > .delivery/<key>/logs/review-spec.diff
   node <skill>/scripts/test-titles.mjs --base <base> > .delivery/<key>/logs/review-test-titles.txt
   ```

   Confirm both diffs are non-empty. A test-only ticket leaves `review-spec.diff` empty: Spec then reads the standards diff + titles. Respec: `<base>` = `delta.base`, paths = `delta.files`.
3. **Review.** Run the `code-review` companion skill, every mode, never replaced by an ad-hoc reviewer. Give it, so it does not look for an issue tracker:
   - fixed point `<base>` and the diff files of step 2 instead of its own diff: Standards reads `review-standards.diff`, Spec reads `review-spec.diff` + `review-test-titles.txt`;
   - spec: `docs/tickets/<KEY>/<KEY>-spec.md` (+ plan when full, + API contract) and `state.userRequested` (in scope, not creep);
   - standards sources: the files in config `docs.standards` and `docs.testing`;
   - extra brief for **Spec**: "For every AC, name the tests that assert its outcome. Flag ACs or branches with no test, tests that only assert a mock was called or an element exists instead of the AC's result, and visual baselines that contradict the AC." Attach the `check-ac-trace.mjs` output;
   - extra brief for **Standards**: "Test files are in scope; judge them against the project's test docs.";
   - both reports in the config's `language`, under 600 words (lite: 400), each finding with file:line and the quoted standard or AC line.

   Save each report to `.delivery/<key>/logs/review-standards.md` / `review-spec.md`.
4. **Verify** findings that would change code: open the cited lines yourself before acting; reviewers can be wrong.
5. **Fix loop: stick to the ACs, at most 2 rounds.** No finding changes code → no rounds. Round 1 applies every verified `fix` / `revert` as one batch, then runs the round check once; round 2 handles only what round 1 left red or broke. Still open after round 2 → report it and put it to the user at G2 (fix now / follow-up). One sub-agent runs every round, continued for round 2.
   - fix: hard standard violations in the diff; implementation that contradicts an AC or the contract; missing or weak tests for an AC.
   - revert: scope creep the agent added on its own (no AC, no user request), unless a project rule forces it on a line the ticket changed.
   - report only: smells, pre-existing issues, points for the product owner or another team. Ask before reverting anything in `state.userRequested`.
   - each fix: regression test first when there is a seam.
   - round check, once per round: `slice-gate.mjs --key <KEY> --label review-r<n> --trace`; changed UI → re-record its evidence (phase 4 steps 2–3).
6. **Write** the report section *Code review* within the 10 KB cap: Standards and Spec separate, one row per finding (id, file:line, verdict fixed / reported / reverted, short reason; smells grouped); *AC ↔ test*; *Scope*; *Requested changes*. Complete every other section, then `check-report.mjs --key <KEY>`; fix every gap before G2.
7. **G2** (main session, SKILL.md → *Gates*):
   1. `check-state.mjs --key <KEY>` again, then `check-ship.mjs --key <KEY>`. Each WARN / FAIL line is a G2 decision (base branch not merged, foreign commits, a guard that will block the commit).
   2. `transition-state.mjs --key <KEY> --to g2 --next "present G2" --reason "review complete"`.
   3. Present G2: the step-1 decisions; review summary; scope (shared files, requested changes); AC ↔ test; test counts; files to eyeball; open rows of `<KEY>-gap.md` and `<KEY>-ui-gap.md`; open external requests; the commit message from `templates/commit-msg.md`. Say that approving G2 lets phase 6 commit (and push per `pushMode`) to `state.branch` with no further approval; the user is asked again only for a guard bypass or a `FAIL` line of `check-ship.mjs`.
   4. Work the user adds (*fix now*, a requested change) → the fix-loop sub-agent (or the main session); record `userRequested`, then repeat step 7.
   5. On approval: `transition-state.mjs --key <KEY> --to ship --gate g2 --next "phase 6: source check, then commit" --reason "G2 approved"`.

## Done when

Every mechanical check is green, every finding has a verdict in the report, at most 2 fix rounds ran and the last round check is green, and G2 is answered with `gates.g2` and `phase: "ship"` stored.
