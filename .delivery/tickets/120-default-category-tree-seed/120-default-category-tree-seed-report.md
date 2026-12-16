# 120-default-category-tree-seed: Report — results, evidence, review

| | |
| --- | --- |
| Ticket | [120-default-category-tree-seed](../../../docs/supporting/plan/tasks/done/120-default-category-tree-seed.md) — Seed cây Danh mục mặc định |
| Code | `feature/120-default-category-tree-seed` — commits: `git log --oneline --grep "120"` |
| Date | 2026-12-17 |
| Mode | lite |
| Results | unit 4/4 (ticket), 592/592 (toàn suite) · e2e 419/419 + 6 skip có từ trước · real API — |

## 1. Summary

AC01–AC03 đạt. `npm run db:seed` tạo năm Danh mục gốc của BR-CAT-30 (Bộ vest, Áo, Quần, Giày, Phụ kiện), upsert theo slug với `update: {}`. Sản phẩm mẫu gắn vào Áo, Quần, Giày, Phụ kiện thay cho bốn Danh mục mẫu tiếng Anh. Chạy seed lại trên `be_demo_test` không tạo trùng; Danh mục cũ có sẵn giữ nguyên.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Năm nhóm BR-CAT-30, một cấp; Sản phẩm mẫu vào nhóm mặc định | `prisma/seed-categories.spec.ts`, TC-CATSEED-001, TC-CATSEED-004 | fake in-memory | ✅ | `evidence/120-default-category-tree-seed/e2e/AC01/` |
| AC02 | Chạy hai lần không đổi; không động vào Danh mục Admin | TC-CATSEED-002, TC-CATSEED-003; `db:seed` thật | `be_demo_test` | ✅ | `evidence/120-default-category-tree-seed/e2e/AC02/`, `.delivery/120-default-category-tree-seed/logs/db-seed-twice.log` |
| AC03 | lint, typecheck, test đạt | gate `review-r1` | — | ✅ | `.delivery/120-default-category-tree-seed/logs/gate/review-r1/summary.md` |

Evidence index: `evidence/120-default-category-tree-seed/INDEX.md`. Look first: `prisma/seed-categories.ts`, `logs/db-seed-twice.log`.

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | important | `prisma/seed-categories.ts` | `toSlug(name)!` | code-quality-conventions: không dùng `!` khi chưa chứng minh an toàn | fixed: khai báo cặp tên/slug; TC-CATSEED-004 kiểm slug = `toSlug` |
| S2 | nit | `prisma/seed.ts` | Slug nhóm gõ tay ở ba nơi; `categoryIds.get(...)!` | smell: Shotgun Surgery | fixed: kiểu `DefaultCategorySlug` (sai slug lỗi typecheck), thiếu id thì throw |
| S3 | judgement | `prisma/seed.ts` | Dữ liệu khởi tạo gọi trong hàm demo | prisma-conventions §5: dữ liệu demo tách hàm riêng | fixed: `main` gọi `ensureDefaultCategories` trước `seedCatalog` |
| S4 | nit | `prisma/seed-categories.spec.ts` | Fake bỏ qua `update`, TC-CATSEED-003 không bắt ghi đè | testing/strategy | fixed: fake áp `update` như Prisma |
| S5 | nit | `prisma/seed.ts` | Slug Sản phẩm vẫn dùng `slugify` riêng | smell: Duplicated Code | reported: có từ trước, ngoài phạm vi |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `prisma/seed.ts` | Không test nào chứng minh DB trắng có Sản phẩm mẫu trong nhóm mới | AC01 | reported: kiểu slug + throw bảo đảm gắn đúng; CI seed DB trắng trước e2e |
| P2 | possibly wrong | `prisma/seed-categories.ts` | Admin đã tạo slug `ao` ẩn hoặc có con: Sản phẩm mẫu gắn vào đó | AC02 | reported: chỉ DB dev/test, Q3 giữ dữ liệu có sẵn |
| P3 | out of scope | `prisma/seed-categories.ts` | Bản dịch `en` và `sortOrder` | — | reported: giữ hành vi seed cũ, thứ tự theo BR-CAT-30 |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-CATSEED-001 (hàng: tên, slug, gốc, thứ tự), TC-CATSEED-004 | đủ | Gắn Sản phẩm mẫu: bảo đảm bằng kiểu, không có test riêng (P1) |
| AC02 | TC-CATSEED-002, TC-CATSEED-003; `db:seed` thật hai lần | đủ | Log: 9 Danh mục trước và sau lần chạy thứ hai |
| AC03 | gate lint, typecheck, tests | đủ | — |

### 4.4 Scope

`check-scope`: SCOPE OK (planned 4, requested 0, shared 0).

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| R1 | DB dev đã seed bản cũ còn `shirts`, `pants`, `shoes`, `accessories` và Sản phẩm mẫu trong đó (Q3) | thấp | người dùng xoá tay nếu muốn |
| R2 | `db:seed` chạy ba lần trên `be_demo_test` (lần ba sau review r1), không đổi số Danh mục | thông tin | — |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |

## 7. Re-run

```bash
npx vitest run prisma/seed-categories.spec.ts
set -a && . ./.env.test && set +a && npm run db:seed && npm run db:seed
```
