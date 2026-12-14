# Capability `real-api`

Proves the ACs that depend on another service (`display`, `external`) against a real shared environment (dev, staging), and adds phase `test-real` between code and verify.

## When it applies

On when the project has a shared environment the user may test against, with accounts the user owns, and the user approves. Never against production. Off → no `test-real` phase; `display` / `external` ACs are proven with mocked data only and the report says so.

## Config

```json
"real-api": {
  "enabled": true,
  "apiBaseUrlEnv": "API_BASE_URL",
  "envFiles": [".env.local", ".env"],
  "auth": { "tokenEnv": "API_TOKEN", "header": "Authorization", "scheme": "Bearer" },
  "roles": {
    "admin": { "storageState": "e2e/.auth/admin.json", "storageKey": "accessToken" },
    "viewer": { "tokenEnv": "VIEWER_TOKEN" }
  },
  "e2eCommand": "npx playwright test --config playwright.real-api.config.ts --retries=0 --reporter=list,json {specs}",
  "loginScript": "seed:login"
}
```

- `apiBaseUrl` or `apiBaseUrlEnv`: the environment's API root. Values never go in committed files when they are secret.
- `auth` / `roles`: where the token comes from: an env var, or a Playwright storage-state file (a localStorage entry or a cookie named `storageKey`). Logging in (MFA, OAuth) is the project's job: a project script named in `loginScript` (`projectScripts`) refreshes the storage state.
- `e2eCommand`: how the project runs its real-API specs; `{specs}` is filled with the ticket's specs. Always `--retries=0`.

## Steps it adds

- **Plan, test data** (plan section 3; lite: spec section 6): per AC branch tested on real data, the state it needs and how to get it:
  - `exists`: already there; confirm with `api.mjs get` that **every field the screen shows has a value** (`--fields`).
  - `seed`: this project can create it through the real API or UI; list each write. Proven only when the create path carries every field the AC shows (contract request body, import template).
  - `external`: needs another team (a state the project cannot create, a defect, a failing dependency). Draft the request now (`templates/external-request.md`).
  - One-shot data (a record a test consumes) names the test that consumes it.
- **Plan, write list:** every permanent write on the shared environment, as the exact label passed to `api.mjs --approved`, with account and target record. Approved once at G1 into `state.approvedMutations`.
- **Plan, schedule:** `.delivery/<key>/real-api-schedule.json`, one item per real-API test: `{ "id", "needs": [], "consumes": [], "dependsOn": [], "mutates": bool, "retries": 0 }`. `check-schedule.mjs --key <KEY>` must be green before G1; its order is the run order in test-real.
- **test-real:** `PHASE.md`.
- **Report section 6** lists every record created or changed on the environment (`state.devRecords`).

## Rules

- A write not in `state.approvedMutations` is never made, whatever runs it (script, spec, UI). A new write found during test-real → ask the user; on approval add its label with `set-state.mjs --push approvedMutations=…`.
- Other people use the same environment: re-check a record with `api.mjs get` right before a write that depends on it.
- Use distinctive values (odd decimals, a ticket suffix in free-text fields where validation allows) so seeded records are found again and never match someone else's.
- One page navigation per test where the app keeps its session in memory; check the rest through the API.
- Tokens, cookies and storage-state files are never committed, printed or copied into the state, logs or evidence (`check-staged.mjs` blocks them).

## Scripts

- `scripts/api.mjs get <path> [--role r] [--fields a,b.c] [--max n]`: reads; JSON trimmed to the fields asked, long signed URLs and token-like values redacted.
- `scripts/api.mjs req <METHOD> <path> ['<json>'] --key <KEY> --approved "<label>" [--role r]`: refused unless the label is in `state.approvedMutations`; logged to `.delivery/<key>/logs/real-api-writes.jsonl`.
- `scripts/check-schedule.mjs --key <KEY>`: unique ids, no cycle, `retries: 0` on writes, one consumer per one-shot resource, every reader ordered before its consumer. Prints `SCHEDULE OK: <order>` or `SCHEDULE RED`.
