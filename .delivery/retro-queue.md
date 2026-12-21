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
