# Retro queue

## 123-catalog-product-layering-cleanup (2026-12-20, full, 3 slices)
- PR #320 was built on an old dev and conflicted with 81/83/122; redone from scratch on current dev.
- Fix: rebase long-lived ticket PRs as soon as a sibling catalog ticket merges.
- Verify gate went red once on `format:check`; run prettier on touched files before the gate.
- Lifecycle spec tx fake lacked `productVariant.findFirst`; new lock test also compared against an
  undefined call order. Fakes should delegate every Prisma method the adapter uses.

## 124-traceability-pass-check (2026-12-21, full, 1 slice)
- The staging guard blocked the commit after G2: literal `it.skip(`/`it.todo(` fixture strings in a
  spec read as skipped tests. Rebuilding them made verification stale and cost a second G2.
- Fix: build skip/todo/only fixture strings from parts from the start; run check-staged before G2.
- The evidence regex first missed `*.e2e-spec.ts`, so a test passed with nothing checked; assert
  the checker found a row before asserting it found no error.

## 51-order-stock-movements-and-inventory-history (2026-12-21, full, 3 slices)
- `script:migrate-drift` was always red on Windows: dt runs gate commands through cmd.exe and the
  command was bash. Moved it to `scripts/check-migrate-drift.sh` (user decision at verify).
- lint-staged failed with "command line is too long" on 73 absolute paths (long evidence names);
  committed code first, then amended the `.delivery/` files. Keep evidence folder names shorter.
- evidence-map keys must be full test titles and gate steps map `step:<name>` → AC, not AC → step.

## 105-remove-guest-checkout (2026-12-21, full, 3 slices)
- e2e global setup does not migrate: a new migration failed e2e until `prisma migrate deploy` ran
  on be_demo_test. Fix: run migrate deploy (guarded to `_test`) right after writing a migration.
- Evidence-map keys must be exact titles or start with the ID, and a key with `/` is a file key;
  two renames made verification stale. Fix: write titles without `/`, map them before verify.
- Only the full e2e run found 8 failures in specs outside the plan (checkout-race, inventory,
  contract recorder) still calling cart/checkout without a login. Fix: grep every caller of a
  route before narrowing an endpoint's auth.
- check-staged flags a pre-existing `it.skip` in any staged file, not only added lines; Husky
  passed. Fix: base issue — scan only added lines.

## 55-checkout-transaction-hardening (2026-12-21, full, 3 slices)
- The first plan put a new `CartCheckoutService` in cart, which lint rule 5 forbids checkout to
  import; rework to `CartService.checkOutActiveCart`. Fix: check rule 5's import surface when a
  plan adds a cross-module call.
- The final gate failed R7 on `order-number.generator.ts` in `services/contracts/`. Fix: name
  contract files `.repository|.verifier|.port` from the start.
- A shared `mockReturnValueOnce` queue leaked between unit tests; `mockReset()` in beforeEach.
- TC-LOCK-002 (concurrent sale price + COD) does not reproduce the deadlock on HEAD; only the
  NOWAIT probe (TC-LOCK-001) is a real red test for lock order.
- Rework after the PR (user changed Q1): the cart now loses only the ordered lines. Fix: when a
  question changes behaviour the user will see, offer the narrower option first.
- collect-evidence refused to overwrite when a renamed test kept the same 80-char slug prefix;
  the stale folder had to be deleted by hand. Fix: base issue — prune by title, not by slug.
- `cmd | tail -1 && next` hid a red gate and let the transition run. Fix: never pipe a gate before `&&`.

## 30-buyer-orders-view-and-cod-cancel (2026-12-22, full, 2 slices)
- be_demo_test held Ticket 105's migrations under pre-rebase names and lacked 51's: e2e blocked
  until the user approved renaming two `_prisma_migrations` rows. Fix: after a rebase that
  renames a migration, note the rename in the PR so local test DBs can follow.
- R11 (plural `@@map`) rejected `order_status_history` from 11-database only at the final gate;
  the migration was reapplied to the test DB. Fix: run `conventions:check` right after a schema edit.
- Evidence map keyed by TC ids collected 0 rows; keys must be full test titles. Fix: generate
  the map from the runner's JSON titles.
- Commit header near 90 chars: git-flow keeps 10 chars for the squash suffix. Fix: aim ≤ 80.

## 53-staff-cod-order-operations (2026-12-22, full, 2 slices)
- be_demo_test still held Ticket 30's draft migration `20261222100000_order_cancellation`, so
  `20261221140000` failed half-applied; fixed on `*_test` only with user approval. Fix: a squash
  that drops a branch migration should say so in the PR, as for 30's renames.
- pre-commit failed on 96 staged paths: lint-staged runs without `--max-arg-length`, so the
  Windows command line (8191) overflowed; the ticket commit was split in three. Fix: add
  `--max-arg-length 7000` to `.husky/pre-commit` (needs its own chore PR).
- First evidence map used TC ids again (0 rows). Fix: generate it from the runner JSON at plan time.

## 89-back-office-audit-and-settings (2026-12-22, full, 6 slices)
- pre-commit overflowed the Windows command line again (164 paths, lint-staged); committed in two
  batches then amend. Same fix as 53: `--max-arg-length` in `.husky/pre-commit` (chore PR).
- Moving `@ApiOperation` into an `applyDecorators` helper turned `swagger:check` R8 red only at
  the final gate. Fix: keep `@ApiOperation` and the typed success response on the route.
- Evidence map wrote the swagger step as `"AC07": "step:…"`; dt reads `"step:<name>": "<AC>"`.
- oxlint finds no file in a slice of only `.json`/`.md`: run that slice gate without `--files`.

## 116-personal-data-access-logs (2026-12-22, full, 2 slices)
- Evidence map keyed by TC id again (0 rows), then two collect errors: titles differing only by
  quoted case values share a folder slug, and a `/` in a title loses its file. Fix: build the map
  from runner JSON with a slug-dedupe step; keep `/` out of test titles.
- New table with FK to users/orders: four e2e cleanup helpers needed a delete first, and one
  spec hit an FK on account_disablements. Fix: grep `test/support/` for `deleteMany` on the
  parent table when a migration adds a RESTRICT FK.
- `prettier --check .` reads the gitignored `.claude/settings.local.json`; add it to `.prettierignore`.

## 73-non-uuid-path-params (2026-12-22, lite, 1 slice)
- `script:format` red on the per-user local settings file again (as in 116); fixed here by adding
  it to `.prettierignore` at the user's request.
- Commit message naming the agent settings folder tripped `no-ai-attribution` (tool-name regex).
  Fix: write "local settings file" in commit and PR text, never the folder name.
- Bug ticket branch was created as `feature/`; renamed to `fix/` before push (git-flow §2).

## 112-marketing-consent-management (2026-12-22, full, 2 slices)
- Three tickets shared one local test DB: the wrapper first used `prisma migrate status`, which
  misses DB-only migrations, so 15 checkout e2e failed on 88's dropped column. Fix: compare
  `_prisma_migrations` with `prisma/migrations` and reset the `*_test` DB on any extra row.
- Review moved the new e2e from `user-profile/` to `administration/` and swapped `vi.fn()` port
  stubs for in-memory fakes. Fix: plan names the e2e folder by owning module and the fakes up front.
- Real Google setup missing: Google branch verified with the fake verifier only (owner's call, Q9).

## 88-inventory-reservation-rows (2026-12-22, full, 2 slices)
- Local test DB runs TimeZone=Asia/Bangkok: adapter-pg writes timestamptz without an offset, so
  `expires_at` drifted 7h from `clock_timestamp()` and 10 e2e failed only locally (CI is UTC).
  Owner chose UTC sessions in PrismaService (Q10). Fix: CI could run one e2e job on a non-UTC DB.
- Evidence map keyed by TC ids again and AC09 written backwards; rebuilt from runner titles.
- Review: new test titles used `Ticket 88 ACxx` instead of rule codes, and the new table lacked
  created_at/updated_at. Fix: plan names the rule code per test and the timestamp columns.

## 86-clock-port (2026-12-23, full, 4 slices)
- G2 found five P0 traceability rows owned only by Task 86 still Not assessed: ticket-flow says the
  ticket is done only when they PASS. The user extended the ticket (S4). Fix: the plan phase reads
  the traceability rows whose Task column names the ticket and plans their tests up front.
- Evidence map keyed by TC ids a third time (after 88); rebuilt from runner titles. Fix: map the
  full title when the TC id sits in brackets at the end.
- A spec under `models/` imported `FakeClock` (rule 1 of the boundaries lint); models take `now`.

## 126-cod-receivables (2026-12-23, full, 2 slices)
- Full e2e went red on seed-admin tests: the shared test-DB lock reset the DB without `db:seed`,
  while CI seeds after migrate. Fix: any local test-DB reset runs the same migrate + seed as CI.
- Review found the rollback AC proved on a fake transaction, not the real placement path, and no
  test for the planned 500-on-missing-receivable branch. Fix: plan one e2e per error branch of the
  spec's API table, through the real caller.
- The first checkout -> payment edge was not added to the module convention (§7). Fix: the plan
  lists the convention line whenever a ticket adds a module dependency.

## 125-transactional-outbox (2026-12-23, full, 3 slices)
- Review found `Symbol` + `@Inject(TOKEN)` for queue options, banned by `.claude/rules/module-architecture.md`;
  the path-scoped rule was not read for the new `infrastructure/` files. Fix: code phase reads the
  `.claude/rules/` files matching each new path before writing it.
- The enqueued-age gauge used `created_at`, so a retried row looked hours stuck; the test only checked
  the metric existed. Fix: plan an assertion on the metric value for each alert in 08-operations.
- Run in a worktree beside 126: the repo git hook reads the main checkout's branch, so every commit
  and push had to be run by the user. Fix: hook resolves the branch from the command's `cd`/`-C`.
- After each rebase onto dev, `dt check-ship` compared HEAD with the old `origin/<branch>`, so the
  new dev commit was "not this ticket's" until the push (126 and 125). Fix (delivery-ticket issue):
  after a rebase compare with `origin/<base>`, or let `--before-push` accept commits on the base.
