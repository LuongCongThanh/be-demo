# Capability `a11y`

Every screen, form or modal the ticket adds or changes has no automatic accessibility violation, and its main flow works from the keyboard.

## When it applies

On when the project has an axe integration (`@axe-core/playwright`, `cypress-axe`, `jest-axe`, `vitest-axe`) and capability `e2e` or component tests can render the screen, and the user approves.

## Config

```json
"a11y": {
  "enabled": true,
  "tool": "@axe-core/playwright",
  "helper": "expectNoA11yViolations(page)",
  "rules": "wcag2a, wcag2aa"
}
```

- `helper`: the project's own assertion when it has one (onboarding finds it); otherwise the plan writes one in the E2E helpers folder with the project's axe package, tags from `rules`.

## Steps it adds

- **Plan:** each screen, form or modal the ticket adds or changes gets an a11y check in its mocked E2E spec (or component test), listed in the test table.
- **Code:** labels on every input, names on icon-only buttons, focus moved into an opened modal and back on close, no colour-only meaning. Call the helper once the state under test is rendered (form open, modal open, error shown).
- **Verify:** the checks are green. A violation in a shared component the ticket did not change → report section 5 with the rule id, not fixed in this ticket unless the user asks.
- **Review:** walk the main flow with the keyboard only (Tab, Shift+Tab, Enter, Space, Esc) in the E2E spec or by hand; record what was walked in the report.
