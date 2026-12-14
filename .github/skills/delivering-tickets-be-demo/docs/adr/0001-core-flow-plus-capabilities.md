# Core flow plus opt-in capabilities

The skill is a fixed core flow (phases, gates, state, slices, review, ship, retro) plus capabilities that onboarding turns on only when the project has what they need (i18n, boundaries, scoped typecheck, related tests, real API, API contract, doc sources, design assets, e2e, a11y, visual, media evidence). It was extracted from a single-project skill whose checks were hard-wired to one stack; dropping those checks would lose them for projects that have the same tools, and keeping them always on would break projects that do not.

## Consequences

- A disabled capability's files are never read and its scripts never run, so it costs no context.
- A capability prefers the project's own tool, then the skill's generic script, and otherwise turns itself off with the reason written to the config.
- `reference/capabilities.md` is the only description of the catalogue; phase files point to it.
