# Test-design manifest

Read in phase 2 when writing `.delivery/<key>/test-design.json`.

Each AC to deliver has `id`, `traits`, `layers`, `techniques`, `techniqueChecks`, and `cases` (observable outcomes, never implementation steps). `check-test-design.mjs` validates the trait consequences, the technique data, and agreement with the plan test table; it ignores layers whose capability is off.

`traits` name what **this project must prove**, not every behaviour the ticket mentions: an `external` AC is `backend-dependent`, and `business-rule` only when this project implements the rule. Vocabulary (the rule engine's): `business-rule`, `numeric-boundary`, `validation`, `multi-condition`, `workflow`, `endpoint-change`, `ui-change`, `user-flow`, `backend-dependent`, `layout-change`, `screen-or-modal`, `form-or-modal`.

`techniqueChecks` uses only the keys named in `techniques`:

```json
{
  "boundary-value": [{ "variable": "amount", "points": ["min-1", "min", "min+1", "max-1", "max", "max+1"] }],
  "equivalence-partition": { "valid": ["supported currency"], "invalid": ["missing currency"] },
  "decision-table": {
    "conditions": ["canRetry", "status"],
    "rules": [
      { "when": { "canRetry": true, "status": "FAILED" }, "outcome": "Retry enabled" },
      { "when": { "canRetry": false, "status": "FAILED" }, "outcome": "Retry hidden" }
    ]
  },
  "state-transition": {
    "valid": [{ "from": "FAILED", "event": "retry", "to": "PENDING", "outcome": "request accepted" }],
    "invalid": [{ "from": "COMPLETED", "event": "retry", "outcome": "action unavailable" }]
  }
}
```

Use only applicable boundary points; labels may be concrete values. Every decision-table rule supplies every condition. State transitions include at least one valid and one invalid transition. The named cases in the plan and test code implement these rows; the manifest is the approved design, not evidence by itself.
