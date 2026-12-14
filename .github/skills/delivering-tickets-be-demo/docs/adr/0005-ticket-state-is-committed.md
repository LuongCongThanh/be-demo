# Ticket state is committed, not kept local

`.delivery/<key>/` (state, source snapshots, check logs) is committed with the ticket, as are `docs/tickets/<KEY>/` and `evidence/<KEY>/`. The source skill kept state git-ignored; committing it lets another machine, another agent or a teammate resume a ticket from its exact phase and see which source version it was built against.

## Consequences

- State and snapshots must never hold secrets or tokens; `check-staged` blocks them.
- Logs are written as short summaries; full raw output stays out of `.delivery/` so the repository does not grow with every run.
- `sessions[]` in the state records agent sessions only by id and start time.
