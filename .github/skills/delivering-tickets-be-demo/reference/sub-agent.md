# Sub-agent contract

Read by every sub-agent this skill starts, before any work. The main session reads only your return and `state.json`, so whatever is not on disk or in the return is lost.

- **Write before returning.** Everything the next step needs goes to disk: `state.json` (slice status, `handoff`, `next`, `blocked`, `devRecords`), plan rows you changed, your report section.
- **Decisions belong to the user.** When you need one (an unapproved write, a blocker, a shared file outside the plan, a guard block, a scope question): record it in `state.json`, return it under *Needs user*, and stop. The answer comes back to you with your context intact when the agent can message you; otherwise a new sub-agent resumes from disk.
- **User-owned fields** (`gates`, `approvedMutations`, `userRequested`, `acceptedPreexisting`, `acceptedRedTests`) are written by the main session only. A red test outside the ticket goes to `notes` and the report.
- **A shared-file change in *Needs user*** carries its blast radius: how many files import it and from which modules, plus the option *leave it unchanged* with what the AC loses then.
- **Return ≤ 15 lines**, in the config's `language`, exactly:

  ```
  <slice / phase>: <done / blocked>
  Files: <names> (<n>)
  Tests: unit <x/y> · e2e <x/y> · real <x/y>
  check-scope: <ok / n files> · check-ac-trace: <ok / missing ACs>
  Plan deviation: <none / what + "plan updated">
  Needs user: <none / one question per line, with options and a recommendation>
  ```

  A phase whose file names extra return fields (phase 1's per-AC digest, the bug root cause) adds them below.
