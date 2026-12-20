# 122-storefront-offering-listing: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [122-storefront-offering-listing](../../../docs/supporting/plan/tasks/todo/122-storefront-offering-listing.md) — Danh sách, tìm kiếm và bộ lọc Storefront cho Phương thức bán |
| Code | `feature/122-storefront-offering-listing` — commits: `git log --oneline --grep "(122)"` |
| Date | 2026-12-20 |
| Mode | full (slices S1–S2) |
| Results | unit 802/802 · e2e 537/537 (6 skipped sẵn có) · real API — |

## 1. Summary

AC01–AC07 đạt, không AC nào bị chặn. `GET /products` nay gồm Sản phẩm chỉ May đo (giá danh sách = Giá từ) và Bộ vest (giá = tổng các món đang bán); lọc size/màu loại chúng; lọc và sắp giá theo giá danh sách. Khối `readyToWear` của mục danh sách có khoảng Giá áp dụng và `inStock` thật như chi tiết, tồn đọc một lần mỗi trang. Contract không đổi kiểu, chỉ đổi giá trị và mô tả của `minPrice`, `maxPrice`, `minRegularPrice`, `maxDiscountPercent`, `readyToWear.*` (Q1, Q9). Sắp xếp bán chạy vẫn chưa có (Q3, ngoài phạm vi).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Sản phẩm chỉ May đo có trong danh sách, tìm kiếm, giá Giá từ | `product-offering-listing.e2e-spec.ts` TC-LIST-001, `product-search.query.spec.ts` | be_demo_test | ✅ | `evidence/122-storefront-offering-listing/e2e/AC01/` |
| AC02 | Lọc size/màu loại Sản phẩm chỉ May đo, tắt Hàng có sẵn | TC-LIST-002, `product-search.query.spec.ts` | be_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | Lọc, sắp giá: Giá từ cho chỉ May đo, Giá áp dụng cho Hàng có sẵn | TC-LIST-003 (biên 350000/350001, 400000/399999), `product-search.query.spec.ts` | be_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | `readyToWear` thật; tắt Hàng có sẵn → `null` | TC-LIST-004, `product-search.spec.ts`, `storefront-product-list.service.spec.ts` | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | Bộ vest trong danh sách, tìm kiếm, giá tổng; bị loại khi lọc size | TC-LIST-005 (2 test), `product-search.query.spec.ts` | be_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | Không hồi quy US-101, US-102, US-103 | `test/storefront/catalog/products.e2e-spec.ts` (20 test ghi nhận, 3 test tên có `/` chạy đạt nhưng không gom được), full `test:e2e` | be_demo_test | ✅ | `…/e2e/AC06/`, `logs/full-e2e.log` |
| AC07 | OpenAPI cập nhật, rà phá vỡ | `openapi:write` (+5/−5, chỉ mô tả), `swagger:check`, verify gate | — | ✅ | `logs/gate/verify/summary.md` |

Evidence index: `evidence/122-storefront-offering-listing/INDEX.md`. Look first: `e2e/AC03/` (thứ tự giữa Giá từ và Giá áp dụng) và `e2e/AC05/` (Bộ vest).

### Verification

Gate: `.delivery/122-storefront-offering-listing/logs/gate/verify/summary.md`, `verification.json`. Toàn bộ `npm run test` (92 file) và `npm run test:e2e` (56 file) đạt trên `be_demo_test`; `migrate-drift` chạy với `.env.test`. Không đổi assertion cũ nào.

## 3. External requests

None.

## 4. Code review

Mode: parallel (hai worker mới, base `HEAD`, diff `.delivery/122-storefront-offering-listing/logs/review-{standards,spec}.diff`). Báo cáo: `logs/review-standards.md`, `logs/review-spec.md`. Một vòng sửa (`review-r1` GATE GREEN), verify chạy lại xanh.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | MEDIUM | `data/ready-to-wear-prices.query.ts:21-47` | CTE giá quét mọi Biến thể ACTIVE cho cả trang lẫn đếm | prisma-conventions (index, đo `EXPLAIN`) | reported: như truy vấn cũ (cũng gom toàn bảng); mục 5 #2 |
| S2 | MEDIUM | `services/storefront-product-list.service.ts:62-65` | `getAvailability` nhận mọi id Biến thể của trang | — | no change: `limit` ≤ 100 (`pagination.dto.ts:19`) |
| S3 | LOW | `services/storefront-product-list.service.spec.ts:72` | tên test thiếu mã luật | testing/strategy.md *Tên test* | fixed: `BR-CAT-18:` |
| S4 | LOW | `data/product-search.query.spec.ts` | assert đoạn SQL dễ vỡ | — | reported: tầng unit G1 duyệt; hành vi phủ ở e2e |
| S5 | LOW | `ready-to-wear-prices.query.ts:49-52` | Sản phẩm thường không kiểm cân nặng/Phom | — | no change: như chi tiết (Q5) |

Smell (reported): luật "món bán được" ở cả SQL và `isReadyToWearSellable`; bốn trường giá lặp qua 4 kiểu; `stockGroups: string[][]`; tên `page()`.

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `product-offering-listing.e2e-spec.ts:173` | bật Hàng có sẵn hết Biến thể chưa assert `readyToWear` | AC04, Q4 | fixed: assert null, `inStock` false |
| P2 | missing | `product-offering-listing.e2e-spec.ts:238` | Bộ vest chỉ May đo hợp lệ chưa assert `readyToWear` | AC05, Q7 | fixed: assert null, `inStock` false, `bespoke` |
| P3 | missing | — | không test `sort=discount_desc` | AC03, Q8 | reported: `maxDiscountPercent` Bộ vest assert 20% |
| P4 | missing | — | không test Bộ vest có Gile | AC05 | reported: `HAVING` chỉ ép hai món bắt buộc |
| P5 | unverified | — | AC06 cần log e2e | AC06 | no change: `logs/full-e2e.log` 537 passed |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | e2e TC-LIST-001: chỉ May đo có mặt, Nháp không, giá = Giá từ, tìm không dấu | yes | — |
| AC02 | e2e TC-LIST-002: size, màu chỉ còn Sản phẩm Hàng có sẵn khớp | yes | — |
| AC03 | e2e TC-LIST-003: thứ tự asc/desc, biên giá, `onSale`, giảm 40% | yes | P3 |
| AC04 | e2e TC-LIST-004, TC-LIST-003 (Q4); unit `isInStock`, service một lần đọc tồn | yes | — |
| AC05 | e2e TC-LIST-005: tổng 4,2 tr, `inStock`, giảm 20%, lọc size loại Bộ vest, chỉ May đo → Giá từ | yes | P4 |
| AC06 | e2e danh sách cũ 23 test; full `test:e2e` | yes | — |
| AC07 | `swagger:check`, OpenAPI chỉ đổi mô tả | yes | — |

### 4.4 Scope

`check-scope` OK (planned 18, shared 0). Không file ngoài plan; `findAll` chuyển từ `ProductService` sang `StorefrontProductListService`, không còn nơi gọi cũ.

### 4.5 Requested changes

None.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Sắp xếp bán chạy (BR-CAT-12) chưa có; khi làm dùng `productSearchSql` để gồm Sản phẩm chỉ May đo (Q3) | medium | Ticket mới |
| 2 | CTE giá tính trên mọi Biến thể ACTIVE mỗi lần gọi danh sách, như truy vấn cũ; cần đo khi dữ liệu lớn | low | — |

## 6. Data left on shared environments

None. E2E chỉ dùng `be_demo_test` và tự dọn.

## 7. Re-run

```bash
set -a && . ./.env.test && set +a
npx vitest run src/modules/catalog/product/data/product-search.query.spec.ts src/modules/catalog/product/models/product-search.spec.ts src/modules/catalog/product/services/storefront-product-list.service.spec.ts
npx vitest run --config vitest.config.e2e.ts test/storefront/catalog/product-offering-listing.e2e-spec.ts test/storefront/catalog/products.e2e-spec.ts
```
