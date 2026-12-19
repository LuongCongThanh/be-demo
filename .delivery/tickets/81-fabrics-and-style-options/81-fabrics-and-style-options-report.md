# 81-fabrics-and-style-options: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [81-fabrics-and-style-options](../../../docs/supporting/plan/tasks/done/81-fabrics-and-style-options.md) — Vải, Kiểu ve, Kiểu cổ và danh sách Vải của mẫu May đo |
| Code | `feature/81-fabrics-and-style-options` — commits: `git log --oneline --grep "(81)"` |
| Date | 2026-12-19 |
| Mode | full (slices S1–S3) |
| Results | unit 257/257 · e2e 128/128 · real API — |

## 1. Summary

AC01–AC10 đạt, không AC nào bị chặn. Thêm bảng `fabrics`, `product_fabrics`, `style_options` với API Admin (CRUD, ảnh presign), `GET /fabrics` công khai có lọc, `PUT /admin/products/:id/fabrics`, và `bespoke.options` trong chi tiết Sản phẩm công khai theo Loại trang phục. Luật đăng bán May đo nay cần ≥ 1 Vải đang hiện; ẩn hoặc gỡ Vải làm Sản phẩm `active` mất Phương thức bán hợp lệ cuối bị từ chối. Đây là thay đổi Contract: chi tiết Admin thêm `bespoke.fabricIds`, chi tiết công khai thêm `bespoke.options`.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Vải: thuộc tính, màu, ảnh; Admin thêm/sửa | `test/admin/catalog/fabrics.e2e-spec.ts`, `fabric.rules.spec.ts`, TC-FAB-001 | be_demo_test | ✅ | `evidence/81-fabrics-and-style-options/e2e/AC01/` |
| AC02 | Kiểu ve, Kiểu cổ: tên, ảnh | `test/admin/catalog/style-options.e2e-spec.ts`, TC-FAB-002 | be_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | Chỉ ẩn/hiện; Vải đã dùng không xoá; quyền | `fabrics.e2e-spec.ts`, `style-options.e2e-spec.ts`, TC-FAB-003, 004 | be_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | Danh sách Vải của Sản phẩm May đo | `test/admin/catalog/product-fabrics.e2e-spec.ts`, TC-FAB-006 | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | May đo hợp lệ cần ≥ 1 Vải hiện; ẩn/gỡ bị chặn | `product-fabrics.e2e-spec.ts`, `product-offering.rules.spec.ts`, TC-FAB-007 | be_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | Nháp không cần Vải; đăng bán chỉ May đo | `test/admin/catalog/products.e2e-spec.ts`, TC-FAB-008 | be_demo_test | ✅ | `…/e2e/AC06/` |
| AC07 | `GET /fabrics` lọc mùa, hoa văn, màu | `test/storefront/catalog/fabrics.e2e-spec.ts`, TC-FAB-005 | be_demo_test | ✅ | `…/e2e/AC07/` |
| AC08 | `bespoke.options` theo Loại trang phục | `test/storefront/catalog/products.e2e-spec.ts`, `product.service.spec.ts`, TC-FAB-009 | be_demo_test | ✅ | `…/e2e/AC08/` |
| AC09 | OpenAPI cập nhật | `npm run swagger:check`, `openapi:write` (+14 path, +18 schema, không xoá) | — | ✅ | `logs/gate/verify/summary.md` |
| AC10 | lint, typecheck, test, e2e, drift | verify gate | be_demo_test | ✅ | `logs/gate/verify/summary.md` |

Evidence index: `evidence/81-fabrics-and-style-options/INDEX.md`. Look first: `e2e/AC05/` (chặn ẩn/gỡ Vải cuối) và `e2e/AC08/` (tuỳ chọn May đo).

### Verification

Gate: `.delivery/81-fabrics-and-style-options/logs/gate/verify/summary.md`, `verification.json`: GATE GREEN, VERIFICATION OK. Không bỏ bước tuỳ chọn nào.

- `migrate-drift` chạy với `DATABASE_URL` của `be_demo_test`; DB dev `nestjs_demo` chưa áp migration của ticket 80, 81 theo quy tắc không chạm DB dev.
- `format:check` (`prettier --check .`) quét `tools/delivery-ticket-updater/target/`: `.gitignore` của thư mục đó nằm lồng nên Prettier không đọc. Sửa bằng một dòng `tools/*/target/` trong `.prettierignore` (plan, file dùng chung).
- Hai tiêu đề test chứa `g/m` làm `collect-evidence` báo "test file not found"; đổi thành "grams per metre".

## 3. External requests

Không có.

## 4. Code review

Mode `parallel`: hai worker riêng (Standards, Spec), mỗi bên chỉ đọc diff của mình. Một vòng sửa; `review-r1` GATE GREEN. Báo cáo: `logs/review-standards.md`, `logs/review-spec.md`.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | should-fix | `product/services/product.service.ts:110-122` | service gọi mapper, trả DTO | module-architecture §3 | reported: nợ có sẵn (`toProductResponse`) |
| S2 | should-fix | `docs/canonical/architecture/01-system.md:89,180,200` | cây `catalog/` thiếu 2 feature | module-architecture §10 | fixed |
| S3 | should-fix | `docs/canonical/testing/traceability.md` | dòng của Ticket chưa PASS | traceability "Ghi PASS" | fixed ở bước ship |
| S4 | should-fix | 14 test (`fabrics`, `style-options`, `product-fabrics` e2e; 3 spec) | tên không mở đầu bằng mã luật | testing/strategy "Tên test" | fixed |
| S5 | nit | `fabric/services/fabric.service.ts:57-60` | tra trước chỉ để kiểm tồn tại | api-conventions | reported |
| S6 | nit | `product/data/prisma-product-storefront.repository.ts:1` | thứ tự import | coding-style | fixed |
| S7 | nit | `src/modules/catalog/README.md:113` | đoạn đặt sai mục | — | fixed |
| S8 | nit | `11-database.md` | link `tasks/done/81-…` | — | fixed khi đóng Ticket |
| S9 | nit | `.prettierignore` | ngoài ticket | git-workflow | reported: cần cho cổng, có trong plan |
| S10 | nit | list Vải/Kiểu; `orderBy createdAt` | không phân trang (R9); không tie-breaker | api-rules R9 | reported: cùng tiền lệ size/màu |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `product/data/prisma-product.repository.ts` `publishCounts` | đăng bán Nháp đồng thời với ẩn Vải đọc Vải chưa commit ẩn | AC05 | fixed: FOR SHARE mọi Vải trước khi đếm; test đỏ khi bỏ khoá |
| P2 | missing | `test/admin/catalog/product-fabrics.e2e-spec.ts` | không có test đồng thời | AC05 | fixed (TC-FAB-007) |
| P3 | missing | unarchive, archive Biến thể | chưa có assertion cho May đo khi Vải đều ẩn | AC05 | reported: cùng đường `publishCounts` |
| P4 | missing | `test/storefront/catalog/fabrics.e2e-spec.ts:53` | không assert thiếu trường mét | AC07 | fixed: so đúng tập khoá |
| P5 | out of scope | `fabric/api/mappers/fabric.mapper.ts` | response công khai có `isHidden`, `code`, `source` | AC01 | reported |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `test/admin/catalog/fabrics.e2e-spec.ts:73-170`, `fabric.rules.spec.ts` | yes | tập khoá đúng, biên Super/g/m |
| AC02 | `test/admin/catalog/style-options.e2e-spec.ts:41-82` | yes | cả hai loại, ảnh |
| AC03 | `fabrics.e2e-spec.ts:40-55`, `style-options.e2e-spec.ts` xoá | yes | |
| AC04 | `product-fabrics.e2e-spec.ts:82-117` | yes | |
| AC05 | `product-fabrics.e2e-spec.ts:121-149` + test đồng thời | yes | sau P1–P2 |
| AC06 | `product-fabrics.e2e-spec.ts:155-187` | yes | |
| AC07 | `test/storefront/catalog/fabrics.e2e-spec.ts:52-80` | yes | |
| AC08 | `test/storefront/catalog/products.e2e-spec.ts:225-290`, `product.service.spec.ts:157-201` | yes | |
| AC09 | gate `script:swagger`, OpenAPI diff | yes | |
| AC10 | verify gate | yes | |

### 4.4 Scope

`check-scope` OK. File dùng chung: `test/support/catalog-fixtures.ts` (spec catalog và cart đã chạy), `scripts/generate-oxlint-boundaries.ts`, `.prettierignore`. Test ticket 80 cập nhật vì luật May đo mới và Contract chi tiết.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Thay đổi Contract: `bespoke.fabricIds` (Admin), `bespoke.options` (công khai); test ticket 80 đã cập nhật theo | medium | CMS, Storefront |
| 2 | Ngoài plan ban đầu, đã bổ sung vào plan: `fabric-image.dto.ts`, `style-option-image.dto.ts`, `api-tags.ts`, port/adapter `product-fabric`, `bespoke-options.ts`, `.prettierignore` | low | — |
| 3 | Kiểu ve/cổ xoá được vì chưa nơi nào tham chiếu (Q4); khi Yêu cầu tư vấn tham chiếu, cần chuyển sang chỉ ẩn | low | ticket consultation-request |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | — | E2E chỉ chạy trên `be_demo_test`, dọn theo prefix trong `afterAll` | không còn |

## 7. Re-run

```bash
set -a; . ./.env.test; set +a
npx prisma migrate deploy --config prisma7.config.ts
npx vitest run src/modules/catalog
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/fabrics.e2e-spec.ts test/admin/catalog/product-fabrics.e2e-spec.ts test/admin/catalog/products.e2e-spec.ts test/admin/catalog/style-options.e2e-spec.ts test/storefront/catalog/fabrics.e2e-spec.ts test/storefront/catalog/products.e2e-spec.ts
~/.agents/skills/delivering-tickets/bin/dt slice-gate --key 81-fabrics-and-style-options --label verify --trace --specs <các spec trên, cách nhau dấu phẩy>
```
