# Capability `related-tests`

A slice runs the tests that can see its change, not only the test named after each changed file, and not the whole suite.

## When it applies

On when the project's test runner can select by dependency, or the skill's script can build the import graph:

| Project | `tool` |
| --- | --- |
| Jest | `npx jest --findRelatedTests {files}` |
| Vitest | `npx vitest related --run {files}` |
| pytest with pytest-testmon | `pytest --testmon` |
| Go | `go test $(go list -deps-of …)` style script of the project |
| JS / TS, no runner support | `node <skill>/capabilities/related-tests/scripts/related-tests.mjs --run {files}` |

Off → `slice-gate.mjs` runs `commands.testFiles` on the tests named after the changed files (`foo.ts` → `foo.test.ts`).

## Config

```json
"related-tests": {
  "enabled": true,
  "tool": "node {skill}/capabilities/related-tests/scripts/related-tests.mjs --run {files}",
  "roots": ["src"],
  "aliases": { "@/*": "src/*" },
  "fallbackDepth": 2
}
```

- `tool`: the tests step of `slice-gate.mjs` for slices; verify still runs what `commands.test` or the ticket's tests cover.
- `roots`, `aliases`, `fallbackDepth`: only for the skill's script. Aliases from `tsconfig.json` / `jsconfig.json` `compilerOptions.paths` are read without config.

## Steps it adds

- **Code:** each slice gate runs the related tests. A red test outside the ticket's files that also fails on the base branch is pre-existing: report it, do not fix it.
- A shared file with many dependants selects many tests; that is the cost of the change, not a reason to narrow the selection.

## Script

`scripts/related-tests.mjs [--run] <file> ...`: import graph of JS / TS / Vue / Svelte files under `roots` (relative imports, aliases, `index` files, `.js` → `.ts`). A changed test is always selected. An internal import the script cannot resolve widens the selection to every test sharing the changed file's first `fallbackDepth` path segments. Prints `RELATED TESTS <n>` and the reason per test; `--run` runs `commands.testFiles` on them and exits with its code.
