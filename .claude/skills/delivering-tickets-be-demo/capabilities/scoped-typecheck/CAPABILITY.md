# Capability `scoped-typecheck`

The project's typecheck already has errors before the ticket. This capability keeps the gate red only for errors the ticket caused.

## When it applies

On when the project has a typecheck command (`tsc --noEmit`, `vue-tsc`, `mypy`, `pyright`, `go vet`, `cargo check`) and onboarding's dry run shows pre-existing errors. With a clean typecheck, leave it off: `commands.typecheck` alone is stricter.

## Config

```json
"commands": { "typecheck": "npx tsc --noEmit -p tsconfig.json" },
"capabilities": {
  "scoped-typecheck": {
    "enabled": true,
    "tool": "node {skill}/capabilities/scoped-typecheck/scripts/scoped-typecheck.mjs {files}"
  }
}
```

- `tool`: what `slice-gate.mjs` runs as its typecheck step (verify, review, and slices when `gate.typecheckOnSlice` is on).
- `command` (optional): a typecheck command used only here, when `commands.typecheck` is not the right one.

## Steps it adds

- **Verify:** errors in files the ticket changed → ticket-caused: fix them (phase 3 rules). Pre-existing errors → report section 5 with the count, never fixed outside the ticket's scope.
- An error the ticket caused in a file it did not change (a changed type breaks a consumer) is counted as pre-existing by the script. Phase 5 review compares the pre-existing count with the base branch; a higher count → find and fix the consumer.

## Script

`scripts/scoped-typecheck.mjs [<file> ...] [--since <ref>] [--command "<cmd>"]`: one run, errors parsed for tsc, mypy / pyright and go build / vet; a line that says error but names no parsable file is counted as unparsed. Files: the arguments, else every file changed since the base branch. Prints `FAIL typecheck: <error>` for ticket-caused errors, then `TYPECHECK OK|RED (<n> in changed files · <m> pre-existing elsewhere)`. A failed command whose output names no file is red, with its last lines.
