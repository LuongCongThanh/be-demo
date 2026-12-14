# Capability `visual`

Screenshot baselines lock the layout of a screen the ticket adds or changes, checked once against the mockup when they are created.

## When it applies

On when the project already uses visual comparison (Playwright `toHaveScreenshot`, Chromatic, Percy, Storybook test-runner snapshots), and the user approves. A first visual setup is its own ticket, not part of a feature ticket.

## Config

```json
"visual": {
  "enabled": true,
  "tool": "playwright toHaveScreenshot",
  "specSuffix": ".visual.spec.ts",
  "tag": "@visual",
  "viewports": ["1920x1080", "1280x720"],
  "update": "npx playwright test {specs} --update-snapshots"
}
```

## Rules

- A visual TC per state the AC names (data, empty, error, modal open, long text), title per `capabilities/e2e/CAPABILITY.md`, file `<screen><specSuffix>` next to the mocked spec, tagged `tag`.
- Deterministic: mocked fixtures only, fixed dates, animations disabled, time-based parts masked.
- Each test sets its viewport first (`viewports`); a layout AC on a wide table or form is also captured at the narrow one.
- Element screenshots for a changed component; a full page only for a new screen.

## Steps it adds

- **Plan:** visual TCs in the test table's *Visual* column (plan step: tests per AC).
- **Code:** the first run creates the baselines (`update`). A baseline locks in whatever is on screen, so check each new one once, before the slice is green: compare it with its AC's mockup (`design-assets`) and write every difference as a row of `docs/tickets/<KEY>/<KEY>-ui-gap.md`: fixed and re-baselined, or a question. No mockup for the AC → one "not compared" row per baseline, for G2. This is the only image the agent reads in a slice.
- Later runs never update baselines, except for an intended UI change of this ticket.
- **Ship:** baselines are committed with their spec.
