# Capability `e2e`

Browser tests prove the ACs a user sees: flows, navigation, what a request sends, what the screen shows for each answer of the backend. They are also the ticket's evidence.

## When it applies

On when the project has Playwright or Cypress set up and the user approves. Off → ACs are proven with unit / component tests only, and the plan says so per AC.

## Config

```json
"e2ePaths": ["e2e/"],
"commands": {
  "e2eSpecs": "npx playwright test {specs}",
  "e2eExclude": "--grep-invert \"{pattern}\""
},
"capabilities": {
  "e2e": {
    "enabled": true,
    "tool": "playwright",
    "evidenceCommand": "npx playwright test --reporter=list,json {specs}",
    "jsonOutputEnv": "PLAYWRIGHT_JSON_OUTPUT_NAME"
  }
}
```

- `e2eSpecs`: what `slice-gate.mjs` runs for the slice's specs, whenever `--specs` is given and the command is set (capability `e2e` is not needed for that; it governs the Playwright recording and evidence only). `e2eExclude`: how a run leaves out the tests the user accepted red (`state.acceptedRedTests`).
- `evidenceCommand` / `jsonOutputEnv`: the verify recording run; its JSON result is read by `collect-evidence.mjs`.

## Rules for every E2E test of the ticket

- **Title** = `<TC id>: <the AC outcome it proves>`, in English: `TC-CART-003: total shows 2 decimals`, not `TC-CART-003: click total`. `collect-evidence.mjs` maps a test by that prefix (`evidence-map.json`), and file names are built from the rest.
- **Mocked by default.** Mock the backend at the network layer with fixtures that follow the saved contract (`api-contract`). A test against a real environment is a real-API test (capability `real-api`), kept in the project's real-API files.
- **Stable waits.** Wait for the element or the response the AC is about; never a fixed sleep, never "network idle" on an app that streams.
- **No focused or skipped tests** are committed (`guards.forbiddenTestPatterns`, git hook).
- **Happy case ends on the AC's screen:** run side branches (cancel, reset, error) first, so the last state is what the AC describes.
- Project helpers and gotchas found at onboarding (`docs/delivery/onboarding.md`) come first; a new pitfall goes to `docs/delivery/gotchas/`.

## Evidence marks (Playwright)

When the project has no equivalent, onboarding offers `templates/evidence.helpers.ts` from this folder for the E2E helpers folder:

- `markAc(locator, 'AC02: no symbol')` after the last `expect` of a happy case outlines the element and labels it, so the `final` screenshot shows what proves the AC.
- `attachStep(page, 'toast after save')` attaches a mid-flow screenshot named `step-<what>`; `collect-evidence.mjs` keeps them in order.

With `evidence.media: false` neither produces files worth keeping; the JSON result alone is the evidence.

## Steps it adds

- **Plan:** each AC that changes a flow or a screen gets TC ids (`TC-<SHORT>-NNN`) and its spec file in the test table; `evidence-map.json` maps each happy-case TC to its AC.
- **Code:** a slice that holds a TC writes and runs that spec (`slice-gate.mjs --specs`).
- **Verify:** one recording run with `evidenceCommand`, output to `.delivery/<key>/logs/e2e.json` (set `jsonOutputEnv` to that path), then `collect-evidence.mjs --key <KEY> --results .delivery/<key>/logs/e2e.json`.
- **Review:** `test-titles.mjs --base <ref>` lists the titles the ticket added; a title that does not state the outcome is renamed.

## Cypress

`collect-evidence.mjs` reads the Playwright JSON format (and Vitest JSON, auto-detected). With Cypress, map each spec file in `evidence-map.json` (a file key: PASS when the verify gate ran it green), and keep the Cypress run's console summary in the verify log.
