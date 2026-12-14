# Resume

Read when `start-run.mjs` prints `READ <skill>/reference/resume.md`: a problem flag, an open slice, or a phase that does not simply continue from `next` (`respec`, `blocked`, `g1`, `g2`, `done`).

## Flags first, before any work

- `BRANCH RED` → ask the user to switch, or to make the current branch the new `state.branch`.
- `FINGERPRINT FAIL` → a local snapshot or mockup changed: explain it before continuing. It complements the remote source check, never replaces it.
- `COMMITS STALE` (a squash or rebase replaced the ticket's commits) → `set-state.mjs --set commits='[{"sha":"<HEAD sha>","date":"…","note":"replaces <old sha>: <subject>"}]'` with the commits it lists on HEAD that hold this ticket's code, before anything else.
- `STATE MISMATCH` (phase spec / plan / g1, yet the ticket's commits are on origin) → a state rebuilt after delivery, unless the user started a re-delivery. Repair `commits`, `mode`, `respecFrom=done` and each approved gate with `set-state.mjs --restore-gate g1=<date> --evidence "<spec section 5 row or report line>"`; then a source change goes to respec, none → done.
- `SLICE OPEN` → when the agent can list its running sub-agents, do so first; a running one on that slice owns it until it returns. Otherwise ask the user whether another session is working on it.
- `COMPANION MISSING <name>` → `reference/companion-skills.md` → *Missing skill*.

## Then by phase

| Phase | Resume |
| --- | --- |
| `respec` | Continue `phases/respec.md` from `next`; GΔ asked but unanswered → present it again from spec section 7 and the impact map. |
| `blocked` | Re-run each `blocked` item's `recheck`; resolve a fixed item with `transition-state.mjs --resolve-blocker <AC>` (`--to blocked` while another remains, otherwise its `resumePhase`); report still-red items, then stop. |
| `g1` / `g2` | Present that gate again from the docs and `state.json`. |
| `done` | The first item below that fits. |

At `phase = done`:

1. `blocked` not empty → re-run each `recheck`; green → re-record that test (phase 4), update the report, fold it in per phase 7 step 4 (after the push: ask about a follow-up ticket commit).
2. `state.branch` ahead of origin → finish phase 7 from `next`.
3. The source check found a change → respec, delta loop.
4. Sources the same → report done, stop.
