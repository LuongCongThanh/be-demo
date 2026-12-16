# 76-drop-one-primary-per-product-index: Bỏ index cũ "một ảnh chính cho mỗi Sản phẩm" — Spec

| | |
| --- | --- |
| Ticket | [76-drop-one-primary-per-product-index](../../../docs/supporting/plan/tasks/todo/76-drop-one-primary-per-product-index.md) |
| Linked docs | [11-database.md](../../../docs/canonical/architecture/11-database.md) (`product_images`: partial UK `(product_id, color_id) WHERE is_primary`) |
| API contract | — (không đổi) |
| External status | — |

## 1. What the ticket does

Admin gắn ảnh chính cho màu B của một Sản phẩm đã có ảnh chính màu A thì nhận 409. Nguyên nhân: index cũ "một ảnh chính mỗi Sản phẩm" của migration đầu tiên chưa bị xoá khi thêm index "một ảnh chính mỗi (Sản phẩm, màu)". Ticket thêm migration xoá index cũ và bật lại test e2e đang `skip`.

| Bug | |
| --- | --- |
| Environment / role | local, `be_demo_test`; Admin |
| Steps to reproduce | `POST /admin/products/:id/images` `{ colorId: A, isPrimary: true }` rồi `{ colorId: B, isPrimary: true }` |
| Actual → expected | 409 "Another primary image was set for this color at the same time" → 201, màu A và B mỗi màu một ảnh chính |
| Red command | `npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/product-images.e2e-spec.ts -t "demotes only A"` → `expected 201 "Created", got 409 "Conflict"` |
| Root cause | `prisma/migrations/20260911030156_init_ecommerce/migration.sql:4`: `product_images_product_id_primary_unique` trên `(product_id) WHERE is_primary` vẫn còn; `20261106120000_sizes_colors_variant_rules` chỉ thêm index theo màu. Xác nhận bằng red command |
| Regression seam | API e2e `test/admin/catalog/product-images.e2e-spec.ts` (chạm DB thật; index không kiểm được ở unit) |

Trace to origin:

| Bug line | Origin AC / decision (ticket, version) | Code today | Verdict |
| --- | --- | --- | --- |
| AC01 | Ticket 64 (phát hiện), `11-database.md` dòng 375 và 993: một ảnh chính mỗi màu | index cũ còn ở `init_ecommerce/migration.sql:4`; `schema.prisma:105` chỉ ghi chú index theo màu | bug |

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Case e2e "a new primary for color A demotes only A; color B keeps its primary" đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt | local | — | Migration mới `DROP INDEX "product_images_product_id_primary_unique"`; bỏ `it.skip` | `prisma/migrations/`, `test/admin/catalog/` | — |
| AC02 | `prisma migrate diff` giữa schema và migrations rỗng | local | — | `schema.prisma` không khai index cũ; kiểm diff | `prisma/schema/` | — |

To code: AC01, AC02. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /admin/products/:id/images` | hành vi | ảnh chính cho màu khác trả 201 thay vì 409 | AC01 |

New errors to handle: —.

## 4. Screens / modules

- `schema.prisma` không khai index nào trên `product_images` cho `is_primary` (partial index không viết được bằng Prisma DSL), nên `migrate diff` không thấy index cũ lẫn index mới.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | — | Nhánh | nhánh mới từ dev / nhánh hiện tại | Nhánh mới `fix/76-drop-one-primary-per-product-index` | Nhánh mới từ dev | default: git-flow, ticket có số | no |
| Q2 | AC01 | Mã luật trong tên test: BR-CAT-05 không nhắc ảnh chính | BR-CAT-05 / không mã | Giữ BR-CAT-05 như Ticket và `describe` hiện có | BR-CAT-05 | default: Ticket mục Nguồn | no |
| Q3 | AC01 | `DROP INDEX` có `IF EXISTS` không | có / không | Có: DB nào đã xoá tay index thì migration vẫn chạy | `DROP INDEX IF EXISTS` | default: migration an toàn khi chạy lại | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: lite. One slice `S1`.

| AC | Files (new / changed) | Change | Unit / component tests | E2E | Visual | Real API |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | `prisma/migrations/20261217090000_drop_product_images_primary_per_product/migration.sql` (mới), `test/admin/catalog/product-images.e2e-spec.ts` | Xoá index cũ; bỏ `it.skip`, tên test thêm mã luật | `test/admin/catalog/product-images.e2e-spec.ts`: TC-PRIMG-001 ảnh chính màu B được 201 và màu A đổi ảnh chính không chạm màu B | — | — | — |
| AC02 | `prisma/schema/schema.prisma` (chỉ đọc), `delivery.config.json` | Không đổi schema; thêm script verify `migrate-drift` (lệnh drift của CI) để gate chứng minh AC02 | `prisma migrate diff` (bước verify `script:migrate-drift`): TC-PRIMG-002 schema và migrations không lệch | — | — | — |

Test design: `.delivery/76-drop-one-primary-per-product-index/test-design.json`. Strings / locale keys: —. Loading / error / empty: —. Shared-environment writes: none (e2e trên `be_demo_test` local).

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
