# Phase test-real — real-API tests on the shared environment

Only with capability `real-api`. Who runs it: one sub-agent (`reference/sub-agent.md`), which goes on into verify in full mode; the main session when the agent has no sub-agents. Read first: `capabilities/real-api/CAPABILITY.md` → *Rules*, `capabilities/e2e/CAPABILITY.md`, and the project's real-API test docs that onboarding found (`docs/delivery/onboarding.md`).

Prerequisites: the base URL and a token for every role the tests use (`api.mjs get <a cheap path>` answers 200). Missing → *needs user* before any run.

**Lite mode:** only `display` / `external` ACs. None left → record "no real API needed: <reason>" in the report and go to verify.

## Steps

1. **Data.** Walk the test data matrix. `exists` → confirm with `api.mjs get … --fields <fields the screen shows>`. `seed` → make only writes in `state.approvedMutations`, through `api.mjs req` or the approved seed script; record each created / changed record with `set-state.mjs --push devRecords='{"id":"…","date":"…","state":"…","note":"…"}'`. A sub-agent whose write is denied returns it under *needs user* with the exact command. `external` and still missing → that AC goes to `reference/blocker.md`.
2. **Schedule.** `node <skill>/capabilities/real-api/scripts/check-schedule.mjs --key <KEY>`; run tests in the printed order. Red → fix the schedule before touching data.
3. **Specs.** Real-API specs live where the project keeps them (onboarding; e.g. `*.real-api.spec.ts`). Titles and evidence marks: `capabilities/e2e/CAPABILITY.md`. Inputs that change per data set (record id, date) come from env vars, so one spec runs on several records. A consuming test runs after every test that needs the unconsumed state. A row-by-row check over a table the AC defines covers every column the AC names, collects the mismatches and asserts once at the end.
4. **Run** with `capabilities.real-api.e2eCommand` and its JSON reporter output under `.delivery/<key>/logs/real-<set>.json`, its console output in `.delivery/<key>/logs/real-<set>.log`. One run per data set (`real-A`, `real-B`, …); diagnose from that log and the trace, never by re-running the whole spec. While diagnosing, re-run only the red test; once fixed, run it once more as its own set (`real-A-<test id>`). Read the log by grep (`passed|failed|Error|Expected|Received`), never whole.
5. **Red?** `diagnosing-bugs` (companion), with `api.mjs` calls as the loop to decide this project vs the other service:
   - defect in this project, in scope → fix it under phase 3 rules, re-run;
   - test defect (selector, timing, viewport) → fix the test; its assertions stay as strict as the AC;
   - green only because the AC's branch never occurred in the data → the test proves nothing for that AC: annotate it `partial` (`test.info().annotations.push({ type: 'partial', description: '<branch seen> only' })`), leave it out of `evidence-map.json` for that AC, and treat the AC as missing data (next line);
   - other service's defect or missing data → `reference/blocker.md`; the test stays red.
6. Green, or only blocked ACs left and the user chose *continue* → `transition-state.mjs --key <KEY> --to verify --next "phase 4: verify and evidence" --reason "real API green or accepted blockers recorded"`. Verify collects these runs with `collect-evidence.mjs --kind real --results .delivery/<key>/logs/real-<set>.json`.

## Done when

- Every real-API test in the plan ran once with `--retries=0` and is green, or its AC is in `state.blocked` with a request in the report.
- Every write made is in `state.devRecords` and its label in `state.approvedMutations`.
- Lite with no AC left: the report says why no real-API test was needed.
