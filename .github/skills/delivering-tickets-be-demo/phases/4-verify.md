# Phase 4 — verify and evidence

Who runs it: with capability `real-api`, the sub-agent of test-real goes on here; otherwise the main session (or one sub-agent in full mode). Goal: proof, per AC, that it holds, stored in `evidence/<KEY>/` and summarised in report section 2.

## Steps

1. **Final checks** (each from the config; skip what is not configured):

   ```bash
   node <skill>/scripts/slice-gate.mjs --key <KEY> --label verify --trace
   ```

   It runs lint, typecheck (capability `scoped-typecheck` splits errors into ticket-caused and pre-existing), the ticket's tests, the ticket's E2E specs, and every enabled capability check, and writes a short summary per command to `.delivery/<key>/logs/gate/verify/`. Ticket-caused red → back to phase 3 rules, fix, run again. Pre-existing red → report section 5.
2. **Record**: the gate already ran the ticket's specs through `commands.e2eSpecs`; capability `e2e` (Playwright) only adds the recording run with the evidence settings of `capabilities/e2e/CAPABILITY.md`. Without Playwright, produce the JSON from the project's own runner for `collect-evidence.mjs --results`: `npx vitest run <specs> --reporter=json --outputFile=<file>` (Vitest JSON is auto-detected next to Playwright JSON; a title may read `TC-X-001: …`, `[TC-X-001] …` or `TC-X-001 (AC01): …`). With `evidence.media: false`, record no screenshots or video: the run's text result is the evidence. Real-API evidence is test-real's green run; record nothing again unless its code changed after that run.
3. **Collect:**

   ```bash
   node <skill>/scripts/collect-evidence.mjs --key <KEY>
   ```

   It writes `evidence/<KEY>/INDEX.md` (one row per test: AC, test, kind, PASS / FAIL + first error line, files), copies the short verify logs, and, when `evidence.media` is on, the screenshots / video of each mapped E2E test, named after what they show. Each test keeps only its latest run (`evidence-prune`); a removed AC's folders are deleted. A file over `evidence.maxFileMB` (default 5) is listed under `LARGE` and asked about before the commit.
4. **Check by name, never by opening.** Read `evidence/<KEY>/INDEX.md`. The passing assertions are the proof; images and video are for the user. Fix gaps: an unblocked AC with no PASS row → its test is missing from `evidence-map.json` or failed; a test title that does not state its outcome → rename it and re-collect. A blocked AC needs its complete blocker (`reference/state.md`) and request instead of a PASS row.
5. **Report section 2** from the index: every unblocked AC points to its evidence; every blocked AC points to its request and says why no PASS exists. Put what the user should look at first on the *Look first* line. Then `transition-state.mjs --key <KEY> --to review --next "phase 5: mechanical checks and review" --reason "verify and evidence complete"`, and print the clear point.

## Done when

- The verify check printed `GATE GREEN`, or every red row is proven pre-existing and reported.
- Every AC has a PASS row in `INDEX.md`, or a complete blocker with `decision: "continue"` and a request.
- Report section 2 links every AC to its evidence or request; `check-report.mjs --key <KEY>` is green for section 2.
