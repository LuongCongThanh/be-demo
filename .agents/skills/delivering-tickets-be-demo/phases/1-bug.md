# Phase 1 (bug) — trace to origin, red loop, root cause

Entered from `phases/1-spec.md` step 1 when the ticket is a bug (`state.type = "bug"`). Goal: the same spec doc as phase 1, plus a verdict per reported line against the ticket that built the behaviour, and, for the real bugs, a **red** command that reproduces the symptom and a root cause confirmed by a probe. No fix here: the fix is the slice in phase 3, built on the red loop.

## Steps

1. **Bug facts** (in the phase 1 sub-agent's digest): steps to reproduce, actual result, expected result, environment, role / account, attachments by name, and the **origin tickets** (every ticket the bug links, with key, type, status and linked spec version). Images stay unopened unless the steps cannot be read without them.
2. **Code map.** One explorer sub-agent, as `phases/1-spec.md` step 4: the files on the reported path. Then `git log --format="%h %ad %s" --date=short -- <those files> | head -20`: every ticket key in it joins the origin tickets.
3. **Trace to origin.** Judge each reported line against what was promised and shipped before anyone diagnoses it. `<env>` = the remote branch of the environment the bug was reported on (config `git.environments`, e.g. `origin/main` for production). Per origin ticket, read only what bears on the reported path:
   - its AC as the source states it **now**, and as it stood when it shipped (its snapshot under `.delivery/<origin>/sources/`, or the version in its spec header);
   - its `docs/tickets/<origin>/<origin>-spec.md` section 2 row and section 5 decisions, and its report's open items;
   - the tests that assert it, and `git log --oneline <env>..HEAD -- <files on the path>` for a fix not yet deployed; for an `<env>` other than the base branch also `git log --oneline <env>..origin/<baseBranch> -- <files>`.
   - No spec for the origin (delivered before this skill) → its commit message bodies and the tests that commit added.

   Each expected-result line becomes an AC bound to the bug's wording, with one **verdict**, the first that fits:

   | Verdict | When | Then |
   | --- | --- | --- |
   | `fixed, not deployed` | a commit in `<env>..HEAD` already changes the symptom | prove it: regression test red on `<sha>^`, green on HEAD; no source change |
   | `fixed on base` | a commit only in `<env>..origin/<baseBranch>` changes the symptom | no code here; cite the commit and its test; the fix reaches `<env>` with the base branch |
   | `spec moved` | the origin AC changed after it shipped and the code follows the old text | a bug against the new text; cite both versions in spec section 7 |
   | `not a bug` | the expected result contradicts the origin AC or a section 5 decision | product owner's verdict needed |
   | `gap` | no origin AC or decision covers the expected result | product owner question, with a recommendation bound to the nearest AC |
   | `bug` | the expected result matches the origin AC / decision and the code differs | diagnose (step 5) |

   Write the verdicts as the *Trace* table of spec section 1. Classify each `bug` line `local` / `display` / `external` as in `phases/1-spec.md` step 5.
4. **Gaps.** Every line not `bug`, `fixed, not deployed` or `fixed on base` is a gap: apply `phases/1-spec.md` steps 7–8, and ask the rest now, before diagnosis, so it covers only real bugs. *Not a bug* → that AC's owner column says `not a bug (PO)`, behaviour and tests unchanged. *Is a bug* → verdict `bug`. Every answer is a section 5 row. Every AC still gets a test-table row (`—` in each column for `not a bug` and `fixed on base`).

   No `bug` line left → skip steps 5–7: the plan holds the regression test of each `fixed, not deployed` line. No such test → no code: plan no slice; once G1 is approved, `transition-state.mjs --to g2 --gate g1 --next "present short G2" --reason "bug needs no code"` (allowed only for a bug with no slices), then a short G2 (verdict table, report, commit message) before phase 6, whose commit holds the docs only.
5. **Diagnose** the `bug` lines in one sub-agent (its return adds the red command, the ranked hypotheses and the root cause). Run the `diagnosing-bugs` companion skill, its phases up to instrumenting; the fix phases run in phase 3. Loops, cheapest first:
   - a unit test at the seam the code map points to, with the reported data as a fixture;
   - an E2E test with the reported response as a mocked route (capability `e2e`);
   - a direct call to the shared environment's API to decide local vs external (capability `real-api`);
   - a real-API E2E only when the symptom needs that environment's state.

   The environment that showed the bug cannot be reached and the local one does not show it → *needs user*: the user gives the captured response or HAR (redacted), replayed as a fixture.
6. **Local or external.** Root cause outside this project → its AC is `external`: draft the request (`templates/external-request.md`) for G1. Every AC `external` → `reference/blocker.md` with `resumePhase: "spec"`, then `transition-state.mjs --to blocked --next "recheck external blockers" --reason "all bug lines are blocked externally"`, stop.
7. **Seam for the regression test.** Name the seam where a test exercises the bug pattern as it occurs at the call site. Only a shallower seam exists → that is the finding, for G1 (test at the shallow seam with the gap noted, or a refactor the user picks).
8. **Write `docs/tickets/<KEY>/<KEY>-spec.md`** from `templates/spec.md`: section 1 holds the bug block and the *Trace* table. Store `state.bug`, then `transition-state.mjs --key <KEY> --to plan --next "phase 2: plan the regression slice" --reason "bug spec and diagnosis complete"`.

## Done when

- At least one `bug` line → `state.bug.redCommand` has run red on the reported symptom; `state.bug.rootCause` names file:line and the confirming probe; every debug log added so far is listed in `state.bug.debugTags`.
- No `bug` line → `redCommand` and `rootCause` stay `null`; each `fixed, not deployed` line names its commit and regression test.
- Every expected-result line has a verdict and is an AC in spec section 2; every gap was answered before diagnosis.
