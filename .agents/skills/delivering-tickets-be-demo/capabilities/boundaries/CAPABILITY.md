# Capability `boundaries`

Code respects the project's dependency directions: which layer or module may import which.

## When it applies

On when onboarding finds a boundary tool (dependency-cruiser, eslint-plugin-boundaries, `import/no-restricted-paths`, Nx module-boundary tags, import-linter for Python) or documented rules in the project docs (e.g. "features never import each other", "UI never calls the HTTP client"), and the user approves.

## Config

Project tool → its command only:

```json
"boundaries": { "enabled": true, "check": "npx depcruise src --config .dependency-cruiser.js" }
```

No tool, rules written in the docs → the skill's script with rules translated from the docs (onboarding shows them at approval):

```json
"boundaries": {
  "enabled": true,
  "check": "node {skill}/capabilities/boundaries/scripts/check-boundaries.mjs {files}",
  "rules": [
    { "name": "feature isolation", "from": "^src/features/(?<f>[^/]+)/", "forbid": ["^@features/(?!$<f>/)", "^src/features/(?!$<f>/)"] },
    { "name": "shared never imports a feature", "from": "^src/shared/", "forbid": ["^@features/", "^src/features/"] },
    { "name": "components go through hooks", "from": "/components/", "except": ["\\.test\\.[jt]sx?$"], "forbid": ["/api/", "^@shared/http"] }
  ]
}
```

- `from`: regex on the file path (project-relative, `/`). Named groups are substituted into `forbid` as `$<name>`.
- `forbid`: regexes on the import specifier as written (alias or relative path).
- `except`: file paths the rule skips (tests that mock a service on purpose, generated code).

## Steps it adds

- **Plan:** a planned file that must cross a boundary (a shared component two features need) → move the code to the shared place in the plan, never import across.
- **Code / verify / review:** the check is green on the ticket's files. A red that the plan cannot avoid → spec question; never add an `except` to make a ticket green without the user's approval.

## Script

`scripts/check-boundaries.mjs [<file> ...] [--since <ref>]`: JS / TS / Vue / Svelte (`import`, `export … from`, `require`, `import()`) and Python (`import`, `from … import`), comments ignored. No files → every file changed since the base branch. Prints `FAIL boundaries: <file>:<line>: <rule>: must not import <x>`, then `BOUNDARIES OK` or `BOUNDARIES RED`.
