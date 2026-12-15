# Phase 3 — test-driven code

Who runs it: SKILL.md → *Sub-agents* (full: one sub-agent per slice; lite or no sub-agents: the main session).

**Read only:** `state.json` (`next`, the `handoff` of the slice's `dependsOn`), the slice row in plan section 0, its AC rows in plan sections 1–2 and spec sections 2 and 5, the project's standards and test docs (config `docs`), and the project gotchas the topic needs (`paths.gotchas`). Another slice's code: search its signature. The report and the whole spec / plan stay closed.

Use the `tdd` companion skill: tests first, then code, in thin steps. The seams it asks you to confirm are the slice's rows of the plan test table, approved at G1: build on them as confirmed. A test at a seam outside the table → add the row and return it under *Needs user* (main session: ask the user).

**Bug ticket:** the slice is the fix phases of `diagnosing-bugs`. Turn the minimised repro into the regression test at `state.bug.seam`, see it red, fix the root cause, see it green, re-run `state.bug.redCommand` on the original scenario. Before the slice check, search for every tag in `state.bug.debugTags`: none may remain.

## One slice per pass

Work only on `state.currentSlice` (unset → the first slice not `done` whose `dependsOn` are all `done`). The main session sets the slice `status: "code"` and `startedAt` before it hands the slice off, so a cleared context right after still shows `SLICE OPEN`.

When the slice check is green: write its `handoff` (≤ 5 lines: exports, decisions, notes for later slices), set `status: "done"`, update `next`. A slice sub-agent returns here.

Then the main session asks the user any *Needs user* item, picks the next ready slice as `currentSlice`, prints the clear point and starts it. After the last slice it runs the `final` check.

## Inside a slice

- Build in the order the project's standards give (default: types → data access → logic → UI → states → edge cases and permissions).
- Write / extend the test next to the source → see it fail → implement → green. While coding, run only the test file you changed (config `commands.testFile`); the full slice check runs once per slice.
- Cover the layers the plan picked for each AC. Test only behaviour the ticket adds or changes. A legacy test of a slice file that breaks is rewritten to the project's current test style in the same slice.
- Capability notes: `e2e` → `capabilities/e2e/CAPABILITY.md` before writing a spec; `design-assets` → its file for colours and icons; `visual` → its file before a visual TC.
- **A red test outside the slice's ACs:** prove whether it is pre-existing on HEAD in a throwaway worktree (`git worktree add <tmp> HEAD`, install dependencies the way the config's `commands.install` says, run the same test there three times, `git worktree remove --force <tmp>`), so the ticket's work tree stays as it is. Red on HEAD, or red only under parallel load → *Needs user* with the evidence; the user's yes goes to `state.acceptedRedTests` and the slice check stops counting it.

## Slice check

One command, one call. It runs the config's commands (lint, typecheck when fast, the selected tests, the slice's E2E specs) plus every enabled capability check, writes full logs to `.delivery/<key>/logs/gate/<label>/` and prints a short table. Green is claimed only from its `GATE GREEN` line:

```bash
node <skill>/scripts/slice-gate.mjs --key <KEY> --label <slice> --files <the slice's files, comma-separated> [--specs <the slice's E2E specs>]
```

Specs given with `--specs` always run through `commands.e2eSpecs` (a Vitest + supertest API suite included), whatever capability `e2e` says. A changed spec file that cannot run is `RED`, never `SKIP`.

`GATE RED` → read only the failing rows; open the named log only when that is not enough. Fix, run again.

After the last slice, run it once over every changed file with `--label final --trace-no-real` (adds `check-ac-trace --no-real`).

## Done when

- Every slice is `done` with its `handoff`; the `final` check printed `GATE GREEN`.
- Bug with a `redCommand`: green on the original scenario, no debug tag left.
- `transition-state.mjs --key <KEY> --to <test-real when real-api is on, else verify> --next "<next phase action>" --reason "all slices and final check green"`.
