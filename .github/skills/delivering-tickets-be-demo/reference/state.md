# state.json

`.delivery/<key>/state.json`, committed with the ticket (ADR 0005). Created in phase 1; updated at the end of every phase, slice and gate through `set-state.mjs` and `transition-state.mjs`. Never holds a token, password or secret.

```json
{
  "key": "PROJ-260", "url": "...", "title": "<ticket title>", "type": "story",
  "branch": "feat/PROJ-260-audit-dashboard", "phase": "code", "mode": "full",
  "gates": { "g1": "2026-10-02", "g2": null },
  "bug": null,
  "slices": [
    { "id": "S1", "acs": ["AC01", "AC02"], "dependsOn": [], "status": "done",
      "handoff": { "exports": ["CurrencyFilter props: options, value, onChange"], "decisions": ["filter shared by 3 screens"], "forNext": ["S2 reuses CurrencyFilter"] } },
    { "id": "S2", "acs": ["AC04"], "dependsOn": ["S1"], "status": "code", "startedAt": "2026-10-03T08:00:00Z" }
  ],
  "currentSlice": "S2",
  "next": "S2: write BalanceSummary test for AC04, then implement",
  "approvedMutations": ["create order for account demo-1"],
  "devRecords": [{ "id": "ORD-8", "date": "2026-09-28", "state": "Completed", "note": "happy case" }],
  "blocked": [{
    "ac": "AC02", "summary": "export returns 404 on empty list", "since": "2026-10-02",
    "request": "docs/tickets/PROJ-260/PROJ-260-report.md#3-external-requests",
    "recheck": "<one command whose exit 0 means fixed>",
    "decision": "continue", "resumePhase": "test-real"
  }],
  "sources": {
    "ticket": { "kind": "jira", "ref": "PROJ-260", "version": "2026-10-01T09:12:00Z", "snapshot": ".delivery/proj-260/sources/ticket-20261001.md", "subtasks": { "PROJ-376": "2026-10-01T08:00:00Z" } },
    "spec": { "kind": "confluence", "ref": "123456", "version": 7, "snapshot": ".delivery/proj-260/sources/spec-v7.md" },
    "apiContract": null
  },
  "sinceRef": null, "respecFrom": null, "delta": null,
  "userRequested": [{ "date": "2026-10-03", "request": "rename column header X", "files": ["src/..."] }],
  "acceptedPreexisting": [],
  "acceptedRedTests": [{ "id": "TC-ORD-006", "reason": "red 2/3 on HEAD", "since": "2026-10-19" }],
  "notes": { "Q3": "contract has no rateDate; the endpoint on staging returns it" },
  "commits": [], "pushMode": "one-commit",
  "sessions": [], "transitions": [], "lastTransition": null
}
```

## Fields

- `type`: `story | bug`. `bug` (bug only): `{ "origins": [...], "redCommand", "rootCause": "<file:line — mechanism — probe>", "seam", "debugTags": [...] }`.
- `branch`: the integration branch. `pushMode`: `one-commit | each`, set at G1; unset reads as `one-commit`.
- `phase`: `spec | plan | g1 | code | test-real | verify | review | g2 | ship | done | respec | blocked`. `test-real` only with capability `real-api`.
- During `phase: "spec"` the state may lack `branch`, `next` and `mode`; from `plan` onward all three are required.
- `slices[]`: ids unique, every `dependsOn` exists, no cycles; `status` `todo → code → done`; `startedAt` written with `code`. `handoff` ≤ 5 lines, only what later slices reuse; a work log belongs nowhere.
- `sources.<name>`: `{ kind, ref, version, snapshot }`. `kind` ∈ `jira | github | markdown | confluence | notion | gdocs | openapi | file`; `version` is what the source reports (timestamp, version number, or the content sha256 for a file / markdown ticket). `apiContract` (capability `api-contract`) adds `pattern` and `scopedSha256`. `null` = not used.
- `source-fingerprints.json` (next to the state): sha256 of every snapshot and mockup file; `check-source-fingerprint.mjs --check` detects local changes, `--update` runs only after phase 1 or respec saves an accepted version.
- `delta` (respec only, until its commit): `{ acs, files, tests, tcs, base }`.
- `blocked[]`: `ac`, `summary`, `since`, `request`, `recheck` (exit 0 = fixed), `decision` (`wait | continue | wip-commit`), `resumePhase` (`spec | plan | code | test-real | verify | review`). `check-state.mjs` rejects an incomplete item.
- `approvedMutations` / `devRecords` (capability `real-api`): writes approved at G1 / writes made.
- `userRequested`, `acceptedPreexisting`, `acceptedRedTests`, `gates`, `approvedMutations`: user-owned; only the main session writes them, after the user's answer. `acceptedPreexisting` entries ending in `/` keep a whole folder; never staged.
- `notes`: the reasoning behind each spec section 5 answer, keyed by its id; read only when the answer is challenged.
- `next`: the one concrete next action, rewritten after every step.
- `commits[]`: `{ sha, date, note? }`; `note` records a WIP commit or a hook bypass the user ran. Informational: recorded in phase 6, never re-written after the phase 7 amend (a commit's own sha cannot be in the file it contains); `check-ship.mjs` also identifies the ticket's commits by the key in the subject.
- `sessions[]`: `{ id, agent, since }`, written by `start-run.mjs`. `transitions[]` and `lastTransition`: appended by `transition-state.mjs`. Never edit them by hand.
