# 76-drop-one-primary-per-product-index: Report — results, evidence, review

| | |
| --- | --- |
| Ticket | [76-drop-one-primary-per-product-index](../../../docs/supporting/plan/tasks/done/76-drop-one-primary-per-product-index.md) — Bỏ index cũ "một ảnh chính cho mỗi Sản phẩm" |
| Code | `fix/76-drop-one-primary-per-product-index` — commits: `git log --oneline --grep "76"` |
| Date | 2026-12-17 |
| Mode | lite |
| Results | unit 588/588 · e2e 10/10 (spec của ticket), 420/420 + 5 skip (toàn suite) · real API — |

## 1. Summary

AC01 và AC02 đạt. Migration `20261217090000_drop_product_images_primary_per_product` xoá index `product_images_product_id_primary_unique`; ảnh chính cho màu thứ hai trả 201 thay vì 409. Test e2e đang `skip` đã bật lại và xanh. `prisma migrate diff` không lệch. Không đổi `src/` hay schema.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Case e2e màu A/màu B đạt; lint, typecheck, test, test:e2e đạt | `test/admin/catalog/product-images.e2e-spec.ts`, TC-PRIMG-001 | `be_demo_test` | ✅ | `evidence/76-drop-one-primary-per-product-index/e2e/AC01/`, `.delivery/76-drop-one-primary-per-product-index/logs/full-e2e.log`, `full-unit.log` |
| AC02 | `prisma migrate diff` giữa schema và migrations rỗng | bước verify `script:migrate-drift`, TC-PRIMG-002 | `be_demo_test` | ✅ | `.delivery/76-drop-one-primary-per-product-index/logs/migrate-diff.log`, verify summary |

Evidence index: `evidence/76-drop-one-primary-per-product-index/INDEX.md`. Look first: `prisma/migrations/20261217090000_drop_product_images_primary_per_product/migration.sql`.

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | nit | `test/admin/catalog/product-images.e2e-spec.ts:152` | Hậu tố `[TC-PRIMG-001]` không có trong `docs/` | testing/strategy.md "Tên test" | reported: TC nằm trong spec `.delivery/tickets/76-…`, cùng mẫu Ticket 118 |
| S2 | nit | `delivery.config.json:53-59` | Bước verify `migrate-drift` lặp lệnh drift của CI | git-flow: tách việc không liên quan | reported: cần để chứng minh AC02 trong gate; ghi trong PR |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | spec §6 | Nhãn TC-PRIMG-002 không khớp evidence-map (`step:script:migrate-drift`) | AC02 | fixed: §6 ghi rõ bước verify |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-PRIMG-001: `attached()` kiểm 201 cho màu B; DB còn đúng một ảnh chính mỗi màu, ảnh A cũ bị hạ | đủ | Red trước khi sửa: 409 (`logs/red.log`) |
| AC02 | `script:migrate-drift` (exit code của `prisma migrate diff`) | đủ | Cùng lệnh CI e2e job |

### 4.4 Scope

`check-scope`: SCOPE OK (planned 4, requested 0, shared 0). `delivery.config.json` có trong plan AC02.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| R1 | BR-CAT-05 không nhắc "một ảnh chính mỗi màu"; luật chỉ ghi ở `11-database.md` | thấp | chủ dự án |
| R2 | Bước `migrate-drift` cần `.env.test` đã nạp khi chạy gate, như e2e | thấp | — |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |

## 7. Re-run

```bash
set -a && . ./.env.test && set +a
npx prisma migrate deploy --config prisma7.config.ts
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/product-images.e2e-spec.ts
npx prisma migrate diff --config prisma7.config.ts --from-config-datasource --to-schema prisma/schema --exit-code
```
