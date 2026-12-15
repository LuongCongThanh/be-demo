# Phase 7 — done, retro note, push

1. **Report.** Finalised and committed in phase 6. Something must change (an external request got answered) → edit it; step 3 folds it in.
2. **Retro note.** Sources: this session; after a cleared context, `state.json`, the report and `.delivery/<key>/logs/`. Append 3–5 lines for this ticket to `.delivery/retro-queue.md` (config `paths.retroQueue`):

   ```
   ## <KEY> (<yyyy-mm-dd>, <mode>, <n> slices)
   - <what cost a retry, a user correction, a guard block, a debug loop or an expensive call — and its cause>
   - <the shortest fix that would have prevented it, if known>
   ```

   Write nothing else now: no gotcha, no rule, no skill edit. Exception: a user correction of *how to work* goes to the agent's memory when the agent has one.
3. **Retro due?** Count the `## ` entries in the retro queue. Count ≥ config `retro.every` (default 7) → after the push, tell the user a retro is due and run `reference/retro.md` when they agree (a gate of its own).
4. **Fold and push.** Stage the retro queue and any report edit by explicit path, `check-staged.mjs --key <KEY>`, then commit per `state.pushMode`: `one-commit` and still unpushed → `git commit --amend --no-edit` (hooks run again); otherwise a new ticket commit `add retro note`. Then:

   ```bash
   node <skill>/scripts/check-ship.mjs --key <KEY>
   ```

   `SHIP OK` → `git push origin <branch>` (and the PR step of phase 6 when `git.flow` is `pr`); leave `state.commits` as recorded (a stale sha after the amend is fine while a commit with the key in its subject is on the branch). A `FAIL commits` line → show the user the listed commits and push only after they decide. Push rejected → `git pull --no-rebase origin <branch>`; conflicts → resolve hunk by hunk by the intent of each side, keep both behaviours unless they contradict, ask the user when they do; finish the merge, run the slice check on the conflicted files, push.
5. **Tell the user:** branch, commit sha, report path, evidence index path, per-AC result, open external requests, shared-environment data created, retro due or not. State plainly what was not verified.

## Done when

- The retro note is in the queue and committed.
- `state.branch` is not ahead of its origin, and the ticket reached origin (as one commit, or as its commits with `each`).
- The final message covers every item of step 5.
