# Retro queue

## 123-catalog-product-layering-cleanup (2026-12-20, full, 3 slices)
- PR #320 was built on an old dev and conflicted with 81/83/122; redone from scratch on current dev.
- Fix: rebase long-lived ticket PRs as soon as a sibling catalog ticket merges.
- Verify gate went red once on `format:check`; run prettier on touched files before the gate.
- Lifecycle spec tx fake lacked `productVariant.findFirst`; new lock test also compared against an
  undefined call order. Fakes should delegate every Prisma method the adapter uses.
