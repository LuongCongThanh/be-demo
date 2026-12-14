# Phase 2 — plan

Goal: a plan the user can approve at G1 in one pass, written to `docs/tickets/<KEY>/<KEY>-plan.md` from `templates/plan.md`. Only when an AC needs a new module, shared component or interface (not a change inside an existing feature), run the `codebase-design` companion skill for that part first.

**Lite mode:** no plan file. Fill spec section 6 with steps 1, 2 (test table and `test-design.json`, `check-test-design.mjs` green), 4 and 5, write the evidence map of step 6, set one slice `S1` with every `local` / `display` AC (none to code → no slice, `phases/1-bug.md` step 4), then run G1.

## Steps

1. **Per AC to code:** every file the code will touch, by name (`check-scope.mjs` reads plan sections 0–1), placed per the project's structure rules (config `docs.standards`). Types, data access, state, UI, user-facing strings (capability `i18n`: the keys for every locale), loading / error / empty states. Smallest change that satisfies the AC; copy patterns from the same feature.
   - **Shared files** (config `sharedPaths`): their own table, why the feature is not enough, old behaviour kept as the default. List their consumers (search the import); their tests run in the slice check. G1 approves each.
2. **Tests per AC.** Pick the layers each AC needs from the matrix below and write the case, not just the layer. Name every test file and TC id in the test table: `check-ac-trace.mjs` matches each row's AC cell verbatim against spec section 2, one AC id per row. TC ids: `TC-<SHORT>-NNN` (`<SHORT>` in capitals, e.g. `TC-LOGIN-001`). The test table is the list of **seams** `tdd` tests at: once G1 approves it, those seams are agreed for phase 3. Bug: the first row of its AC is the regression test at the seam from spec section 1, red before the fix.

   Write `.delivery/<key>/test-design.json` for every AC to deliver (`reference/test-design.md`), then run `node <skill>/scripts/check-test-design.mjs --key <KEY>` until green. G1 approves the traits, techniques and cases.

   | Layer | Required when the AC… | Capability |
   | --- | --- | --- |
   | Logic (unit, no mocks, boundary table) | has a business or validation rule | — |
   | Contract (unit on the data-access layer) | adds / changes an endpoint, param or response field | — |
   | Component / integration | changes UI or adds a data call: loading / error / empty / data, permissions, interactions, strings | — |
   | Narrow unit (hook, helper) | has a branch the component test cannot reach — say which | — |
   | Behaviour (mocked E2E) | changes a flow: one TC per branch, assert the request sent, URL state, navigation | `e2e` |
   | Accessibility | adds or changes a screen, form or modal | `a11y` |
   | Keyboard | adds a form or modal: Tab order, Enter, Esc, focus return | `e2e` |
   | Visual | adds a screen or changes layout to match a mockup | `visual` |
   | Real data | depends on another service (`display` / `external`) | `real-api` |

   Layers whose capability is off are not planned; the report says which ACs rely on the remaining layers.
3. **Test data** (capability `real-api`): the data matrix per `capabilities/real-api/CAPABILITY.md`.
4. **Write list** (capability `real-api`): every permanent write on a shared environment the phases will do, with account and target record. Approved once at G1, then run without asking again.
5. **Pre-existing issues on touched screens** (capability `a11y` or `visual`): probe each screen the ticket changes once on HEAD, before any code change; every violation found is pre-existing: list it for G1 with its cause and the options *fix in this ticket* / *suppress with a ticket key the user gives*.
6. **TC → evidence map:** `.delivery/<key>/evidence-map.json`: `{ "<TC id or test name>": "<AC or AC range>" }`. Happy-case tests only need to cover every AC once.
7. **Slices.** Group the ACs to code into vertical slices: each a thin end-to-end change (types → data → logic → UI → tests), green on its own, one session in size.
   - One slice when the ticket touches one screen or module and has ≤ 5 ACs to code.
   - Otherwise group by screen or flow; ACs sharing files go together; aim for 2–5 slices.
   - `dependsOn` only when a slice needs another's code.
   - Each slice lists its ACs, files, unit tests and E2E TC ids; real-API TCs stay global.

   Write the slice table into plan section 0 and `state.slices` (`status: "todo"`), `currentSlice` = the first ready slice.
8. `transition-state.mjs --key <KEY> --to g1 --next "present G1" --reason "plan and slices complete"`, then `check-state.mjs --key <KEY>` (rejects missing dependencies, duplicate ids, cycles), then **G1** (SKILL.md → *Gates*).

   Always covered: mode and slices; AC owners; the test table (layer and case per AC; bug: regression seam and root cause with ranked hypotheses); shared files; proposed ADRs; open questions from phase 1, each tied to an AC (rows settled by `default:` go in the summary table only); `pushMode` (`one-commit`, or `each` when the user wants every commit pushed).

   Covered when they apply: the write list; data the project cannot create + the drafted external request; an external service not ready → wait, or build against the contract with fixtures plus an alignment step; the branch rename from `check-ship.mjs --branch-only`; pre-existing violations of step 5; visual ACs: mockup files present, or values to ask for; a new screen whose mockup is missing or ambiguous → the option *throwaway UI first* (`prototype` companion skill, deleted before the first slice).

   On approval store `gates.g1` (via `--gate g1`), `approvedMutations` and `pushMode`, run `transition-state.mjs --key <KEY> --to code --gate g1 --next "phase 3: start currentSlice" --reason "G1 approved"`, then print the clear point. A needed external request does not stop phase 3: build against fixtures and mark the AC in `blocked`.

## Done when

- Every AC to code has its files, test files and TC ids in the plan (lite: spec section 6).
- Every AC to deliver has a test-design entry; `check-test-design.mjs` is green.
- `check-ac-trace.mjs --key <KEY>` prints spec and plan within their size limits.
- Every slice is in plan section 0 and `state.slices`; G1 is answered and stored.
