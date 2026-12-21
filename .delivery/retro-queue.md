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
