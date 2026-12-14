# 118-category-tree-leaf-only: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [118-category-tree-leaf-only](../../../docs/supporting/plan/tasks/todo/118-category-tree-leaf-only.md) — Cây Danh mục mặc định và chỉ gán Sản phẩm vào Danh mục lá |
| Code | `feature/118-category-tree-leaf-only` — commits: `git log --oneline --grep "118"` |
| Date | 2026-12-14 |
| Mode | full (slices S1, S2) |
| Results | unit 37/37 (5 spec của ticket; toàn bộ 788/789, 1 đỏ có từ trước) · e2e 10/10 TC-CATLEAF (toàn bộ 375/375, 6 skip) · real API — |

## 1. Summary

AC01, AC02, AC03 và AC05 đạt. AC04 (seed cây mặc định) được tách sang ticket sau theo quyết định G1 (Q7): chưa có danh sách nhóm đã xác nhận, câu hỏi cho PO nằm trong `118-category-tree-leaf-only-gap.md`. Quy tắc chỉ gán Sản phẩm vào Danh mục lá được giữ khi chạy đồng thời nhờ khoá cây dùng chung (ADR 0033). Script rà soát chạy trên DB dev local cho kết quả sạch; người dùng chạy trên DB thật và dán kết quả vào PR (Q5).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Gán Sản phẩm vào Danh mục cha trả 400; lá đang ẩn vẫn nhận; thêm/chuyển con vào Danh mục có Sản phẩm trả 409 | `test/admin/catalog/products.e2e-spec.ts`, `test/admin/catalog/categories.e2e-spec.ts`, TC-CATLEAF-001..006 | DB test local | ✅ | `evidence/118-category-tree-leaf-only/e2e/AC01/` |
| AC02 | Gán Sản phẩm và thêm con chạy đồng thời không để Sản phẩm nằm ở Danh mục cha | `test/system/category-leaf-race.e2e-spec.ts`, TC-CATLEAF-007, TC-CATLEAF-009 | DB test local, 2 × 20 vòng song song sau barrier | ✅ | `evidence/118-category-tree-leaf-only/e2e/AC02/` |
| AC03 | Script rà soát chỉ đọc, sạch → exit 0, có vi phạm → exit 1 | `scripts/category-leaf-audit.spec.ts`, `test/system/category-leaf-audit.e2e-spec.ts`, TC-CATLEAF-008 | DB test local; DB dev local: `clean (0 violations)` | ✅ | `evidence/118-category-tree-leaf-only/e2e/AC03/` |
| AC04 | Seed mặc định khớp danh sách nhóm đã xác nhận | — | — | removed (Q7, tách ticket) | `118-category-tree-leaf-only-gap.md` |
| AC05 | lint, typecheck, test, e2e đạt; OpenAPI chỉ đổi mô tả lỗi, không phá | `src/modules/catalog/category/admin/controllers/category-leaf-contract.spec.ts`, TC-CATLEAF-010, `swagger:check` | — | ✅ | `evidence/118-category-tree-leaf-only/e2e/AC05/` |

Evidence index: `evidence/118-category-tree-leaf-only/INDEX.md`. Look first: `e2e/AC02/tc-catleaf-007/` (test đồng thời, đỏ khi bỏ khoá), `docs/canonical/adr/0033-category-leaf-only-enforced-with-tree-lock.md`.

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | hard | `test/admin/catalog/*.e2e-spec.ts`, `test/system/category-leaf-*.e2e-spec.ts`, unit spec mới | Tên test không bắt đầu bằng mã luật | `testing/strategy.md` §Tên test | fixed: `BR-CAT-32[.1/.2]: … [TC-CATLEAF-0xx]` |
| S2 | hard | `category.service.spec.ts:62` | `vi.fn()` thay Port | `testing/strategy.md` §Quy ước | fixed: fake `InMemoryCategoryTree extends CategoryRepository` |
| S3 | medium | `category-leaf-race.e2e-spec.ts` | Không có barrier; không kiểm lý do bên thua | `testing/strategy.md` §Test đồng thời | fixed: barrier, kiểm `InvalidInputError`/`ConflictError` |
| S4 | low | race/audit e2e, `categories.e2e-spec.ts:639` | Dữ liệu tạo thô, vòng dọn lặp, tên `holding` mơ hồ | `testing/strategy.md` §Dữ liệu | fixed: helper trong `test/support/catalog-fixtures.ts`, `categoryHoldingProduct` |
| S5 | low | `scripts/category-leaf-audit.ts:19,34` | Field `isVisible` thừa; Data Clump | smell | fixed |
| S6 | low | `product-test-services.ts:43` | Chép mã khoá `724061319` và hình dạng port của category | smell (Shotgun Surgery) | reported: chỉ là test helper, lint ranh giới xanh |
| S7 | low | `category.module.ts:9` | Re-export cả `CategoryCoreModule` | `module-architecture.md` §Boundaries | reported: lint import xanh, product chỉ dùng `CategoryService` |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `category-leaf-race.e2e-spec.ts` | Chỉ đua tạo Sản phẩm với tạo con | AC02 "Khoá cây chung cho cả hai đường ghi" | fixed: thêm TC-CATLEAF-009 (PATCH Sản phẩm ↔ chuyển Danh mục) |
| P2 | possibly wrong | `admin-product.service.ts:74` | Gửi lại `categoryId` cũ đang là cha → 400 | Q3 "khi có trong body" | reported: đúng Q3 và ADR 0033; script AC03 phải sạch trước deploy |
| P3 | out of scope | `category-core.module.ts`, `product.repository.ts` | Chuyển `CategoryService` vào Core, bỏ `categoryExists` | spec §4 | accepted: cần cho ranh giới |

Vòng sửa: 1 (`review-r1`), mọi dòng xanh trừ `format:check` (CRLF, đã chấp nhận). Vòng 1 bắt được một lỗi dữ liệu test (Danh mục tạo thô thiếu bản `en`); đã sửa trong test.

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-CATLEAF-001..006, unit `admin-product`/`admin-category`/`category.service` spec | yes | kiểm message và DB không đổi; ARCHIVED/DRAFT/ACTIVE |
| AC02 | TC-CATLEAF-007, TC-CATLEAF-009 | yes | test đỏ khi bỏ khoá; kiểm lý do từ chối |
| AC03 | TC-CATLEAF-008, `category-leaf-audit.spec.ts` (6) | yes | DB dev local: clean |
| AC05 | TC-CATLEAF-010, `swagger:check` | yes | — |

### 4.4 Scope

`check-scope.mjs`: OK (planned 20, plumbing 28, shared 0). File ngoài plan ban đầu đã thêm vào plan: `product-test-services.ts`, `category-leaf-contract.spec.ts`, `test/support/catalog-fixtures.ts`, `.prettierignore`. `oxlint.json` chỉ khác EOL, không commit.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-14 | Thêm `.delivery/` vào `.prettierignore` (snapshot nguồn giữ nguyên byte, tài liệu ticket có giới hạn dung lượng) | `.prettierignore` | `format:check` không còn báo `.delivery/` |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | `format:check` đỏ trên máy local chỉ vì `core.autocrlf=true` cho bản làm việc CRLF (có từ trước, ngoài ticket); `prettier --end-of-line auto` sạch. Người dùng chấp nhận là lỗi môi trường, CI Linux là nơi kiểm thật | low | user |
| 2 | Script rà soát phải chạy trên DB thật trước khi deploy; kết quả dán vào PR (Q5). Deploy code là ràng buộc có hiệu lực (Q6) | medium | user |
| 3 | AC04 tách sang ticket sau, chờ PO xác nhận danh sách nhóm | low | PO |
| 4 | DB `_test` local còn migration `20261210090000_legacy_auth_conversion` chưa áp; không ảnh hưởng ticket | low | user |
| 5 | Unit `scripts/hooks/enforce-template-hook.spec.ts` đỏ trên Windows (exit 127, có từ trước, ngoài ticket) | low | user |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | — | Không ghi gì lên môi trường dùng chung; script rà soát chỉ đọc | — |

## 7. Re-run

```bash
npx vitest run src/modules/catalog scripts/category-leaf-audit.spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/products.e2e-spec.ts test/admin/catalog/categories.e2e-spec.ts test/system/category-leaf-race.e2e-spec.ts test/system/category-leaf-audit.e2e-spec.ts
npx tsx scripts/category-leaf-audit.ts
node .claude/skills/delivering-tickets-be-demo/scripts/slice-gate.mjs --key 118-category-tree-leaf-only --label verify --trace
```
