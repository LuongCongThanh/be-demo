# Respec — a ticket source changed

Entered when the source check (SKILL.md → *Source check*) finds a newer version of a `state.sources` entry. Goal: work only on what changed, with the user's approval of the impact, and never keep building on an outdated AC.

`state.respecFrom` holds the interrupted phase. `state.sources` moves to the new versions only at step 9, so every run until then finds the change again and resumes here.

## Steps

1. **Fetch the new version** of each changed source (`reference/source-check.md` → *Sources*) and save it next to the old snapshot.
2. **Diff** old snapshot vs new: `git diff --no-index --word-diff .delivery/<key>/sources/<source>-<old>.md .delivery/<key>/sources/<source>-<new>.md > .delivery/<key>/logs/respec-<source>.diff`, then read the diff. Structured fields (AC list, sub-tasks, links): compare directly. No old snapshot → the source's own history, or ask the user for the old version; never guess the delta.
3. **Classify each AC:** `added` / `changed` / `removed` / `unchanged`. Wording-only edits that keep the behaviour → `unchanged`, quoted in the change log. A changed AC may also change its owner.
4. **Impact map** for every non-`unchanged` AC, from the plan's test and slice tables (lite: spec section 6): code files and tests tied to the AC; slices containing it; section 5 decisions the new text contradicts; shared-environment writes not yet approved; external dependencies → request if not ready; evidence whose test, code or screen moves → `delta.tcs` (a `removed` AC's evidence goes at the next collect).
5. **Update the spec.** Over 7.5 KB → first merge superseded section 5 rows and older section 7 rows into one line each. AC table and API table to the new version; header version; one section 7 row per change. Contradicted section 5 decisions → mark `superseded by <version>`, keep the row. Update the plan (or spec section 6) for the affected ACs only.
6. **Gate GΔ** (SKILL.md → *Gates*): change log per AC, impact map, slices / phases that reopen, new writes, external requests, and new open questions (`grilling` only for real gaps). Never change code before approval.
7. **Delta scope.** On approval write `state.delta`: `{ "acs", "files", "tests", "tcs", "base" }` from the impact map. `base` = the last ticket commit after ship, else a tree of the work tree taken now:

   ```bash
   cp .git/index .delivery/<key>/respec.index && GIT_INDEX_FILE=.delivery/<key>/respec.index git add -A && GIT_INDEX_FILE=.delivery/<key>/respec.index git write-tree; rm .delivery/<key>/respec.index
   ```

   Until the respec is done, every later phase works on `state.delta` only.
8. **Reopen** per `state.respecFrom`:

   | Interrupted at | Then |
   | --- | --- |
   | spec / plan / g1 | finish the plan with the new ACs; G1 covers everything, no GΔ, no delta |
   | blocked | the row of the blockers' `resumePhase`; store it as `respecFrom` |
   | code | slices with a changed / removed AC → `status: "todo"` (done ones too); a new slice for added ACs; continue phase 3 |
   | test-real / verify / review / g2, or ship with no ticket commit | as for code, then the later phases on the delta |
   | ship with no commit, every AC `unchanged` | docs only (section 7), staged with the ticket commit; `respec → ship` |
   | ship with a commit, or done | **delta loop**: new slices for the changed ACs, phases 3 → 7 on the delta, a second ticket commit (`update for <source> <new version>`), approved at G2 |
   | done, every AC `unchanged` | docs only; back to `done` (`respec → done` needs `respecFrom = "done"` and an empty delta) |

   | Phase | On the delta |
   | --- | --- |
   | 3 code | slice check with `--files <delta.files>`, final check too |
   | test-real | only `delta.tcs` |
   | 4 verify | re-collect only `delta.tcs`; removed ACs' evidence deleted |
   | 5 review | `code-review` on `git diff <delta.base> -- <delta.files>`; spec = the changed AC rows and their section 7 rows |
   | 6 ship | stage the delta files and docs |

9. Update `state.sources`, run `check-source-fingerprint.mjs --key <KEY> --update`, transition from `respec` to the target with the table outcome as `--reason`, then clear `respecFrom`. `transition-state.mjs` clears `delta` at `ship → done`.

## Test rules for a changed AC

- Change the test to the new AC text **first**, see it fail, then change the code.
- Removed AC → delete its tests and the code that only served it (check nothing else uses it).
- Weaken or delete an assertion only when a new AC line requires it; quote that line in the report.
- `check-ac-trace.mjs` passes again (in the delta loop it also searches the commits in `state.commits`; do not pass `--since`).

## Done when

- Every non-`unchanged` AC has an impact row and a section 7 row.
- GΔ is answered; `state.delta` holds the impact map.
- `state.sources` holds the new versions.
