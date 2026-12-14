# Blocker (external dependency)

Read when a test or probe shows that something outside this project stops an AC: a defect in another service, data the project cannot create, another team's unfinished work, an unavailable environment.

1. Keep the test as strict as the AC.
2. Write the request from `templates/external-request.md` into report section 3 *External requests*, in the language its readers use.
3. Add the complete blocker `reference/state.md` → `blocked[]` defines (`recheck`, `decision`, `resumePhase` included); `check-state.mjs` rejects an incomplete one.
4. Ask the user, then store the answer in spec section 5 (`spec-decision.mjs`):

| Answer | Then |
| --- | --- |
| **wait** | `transition-state.mjs --to blocked --next "recheck blockers" --reason "user chose wait"`, stop. |
| **continue** | Go on through verify, review and G2 with the AC open; ship carries it as open. |
| **WIP commit** | Stage and commit now per `phases/6-ship.md` steps 2–4 with a commit note containing `WIP`; then verify what the environment allows, and go `--to review --next "review WIP with blocker" --reason "user chose WIP commit"`. |
