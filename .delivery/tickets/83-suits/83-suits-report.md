# 83-suits: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [83-suits](../../../docs/supporting/plan/tasks/done/83-suits.md) — Bộ vest liên kết Áo vest, Quần âu và Gile |
| Code | `feature/83-suit-links` — commits: `git log --oneline --grep "(83)"` |
| Date | 2026-12-19 |
| Mode | full (slices S1–S3) |
| Results | unit 789/789 · e2e 531/531 (6 skipped sẵn có) · real API — |

## 1. Summary

AC01–AC08 đạt, không AC nào bị chặn. Thêm bảng `suit_components` và `PUT /admin/products/:id/suit-components`; Hàng có sẵn của Bộ vest nay hợp lệ khi Áo vest và Quần âu đều `active` với Hàng có sẵn hợp lệ, không cần cân nặng hay Biến thể. Thao tác trên một món làm Bộ vest `active` mất Phương thức bán hợp lệ cuối bị từ chối. Chi tiết công khai trả `suitComponents` và giá tổng; Giỏ hàng, Tính thử, Đơn hàng không đổi. Contract: chi tiết Admin và công khai thêm `suitComponents` (thêm, không xoá trường).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Liên kết đúng loại, số lượng, Giới tính; Bộ vest không có Biến thể | `test/admin/catalog/suits.e2e-spec.ts`, `suit.rules.spec.ts`, TC-SUIT-001..003 | be_demo_test | ✅ | `evidence/83-suits/e2e/AC01/` |
| AC02 | Hàng có sẵn Bộ vest từ Áo vest + Quần âu, không cân nặng | `product-offering.rules.spec.ts`, TC-SUIT-004 | be_demo_test | ✅ | `…/e2e/AC02-AC03/` |
| AC03 | Nháp thiếu món; đăng bán cần món hợp lệ và ≥ 3 ảnh Bộ vest | `suits.e2e-spec.ts`, `admin-suit.service.spec.ts`, TC-SUIT-004 | be_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | Thao tác trên món bị chặn khi Bộ vest mất hợp lệ; còn May đo thì cho | `suits.e2e-spec.ts`, `admin-suit.service.spec.ts`, TC-SUIT-005 | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | May đo của Bộ vest như Sản phẩm khác | `suits.e2e-spec.ts`, TC-SUIT-006 | be_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | API Admin liên kết; chi tiết công khai trả món, Giá áp dụng, còn hàng | `test/storefront/catalog/suits.e2e-spec.ts`, TC-SUIT-007 | be_demo_test | ✅ | `…/e2e/AC06/` |
| AC07 | Giỏ hàng → COD, tồn trừ từng Biến thể | `test/storefront/catalog/suits.e2e-spec.ts`, TC-SUIT-008 | be_demo_test | ✅ | `…/e2e/AC07/` |
| AC08 | OpenAPI, cổng verify | `openapi:write` (+298/−2, chỉ thêm), `swagger:check`, verify gate | be_demo_test | ✅ | `logs/gate/verify/summary.md` |

Evidence index: `evidence/83-suits/INDEX.md`. Look first: `e2e/AC04/` (chặn thao tác trên món) và `e2e/AC06/` (hình dạng `suitComponents`).

### Verification

Gate: `.delivery/83-suits/logs/gate/verify/summary.md`, `verification.json`. Toàn bộ `npm run test:e2e` (55 file) và `npm run test` (89 file) đạt; `e2e:contract-report` 123/123 operation có happy path. `migrate-drift` chạy với `.env.test` (be_demo_test): DB dev lệch `dev` (gotcha `local-e2e-database.md`). Spec rate limit cần Redis: chạy `docker compose up -d redis` trước.

Assertion đổi có lý do (luật mới của ticket): `product-offering.rules.spec.ts` bỏ dòng "SUIT không Phom hợp lệ nhờ Biến thể" (thay bằng bảng Bộ vest); `admin-product.service-garment.spec.ts` và `test/admin/catalog/products.e2e-spec.ts` (TC-GARMENT-004): Sản phẩm có Biến thể không đổi sang Bộ vest (Q5), Bộ vest đăng bán nhờ Áo vest + Quần âu thay cho Biến thể riêng.

## 3. External requests

None.

## 4. Code review

Mode: parallel (hai worker mới, base `HEAD`, diff `.delivery/83-suits/logs/review-{standards,spec}.diff`). Báo cáo: `logs/review-standards.md`, `logs/review-spec.md`. Một vòng sửa (`review-r1` GATE GREEN).

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | MEDIUM | `product/services/storefront-suit.service.ts:11-15` | Service mới import DTO, mapper | module-architecture-conventions.md:56 | fixed: trả model miền; `ProductService` map (nợ cũ ở đó thuộc Ticket 123) |
| S2 | LOW | `product/services/admin-product.service.ts` | 194/200 dòng | `max-lines` 200 | reported |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `test/admin/catalog/suits.e2e-spec.ts:198-200` | 3 thao tác chỉ assert 400 | AC04 | fixed: assert message luật Bộ vest |
| P2 | missing | `product/services/admin-suit.service.ts:23` | id trùng bị gộp, không test | AC01 | reported (hành vi chọn, như `setFabrics`) |
| P3 | missing | `test/storefront/catalog/suits.e2e-spec.ts` | route slug không test | AC06 | reported (chung `findDetail`) |
| P4 | missing | `test/storefront/catalog/suits.e2e-spec.ts:99` | e2e có min = max | AC06 | reported (unit `sumSuitStats` phủ) |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | admin suits e2e: body PUT, GET admin, 400 kèm message, DB count 0; `suit.rules.spec.ts` | yes | — |
| AC02 | `product-offering.rules.spec.ts` bảng Bộ vest; e2e đăng bán `weightGrams: null` | yes | — |
| AC03 | e2e: Nháp thiếu món, 400 `a linked TROUSERS`, 2 ảnh 400, 3 ảnh 200 | yes | — |
| AC04 | e2e: 5 thao tác 400 kèm message, trạng thái giữ `ACTIVE`; còn May đo 200; Gile 200 | yes | — |
| AC05 | e2e: Bộ vest chỉ May đo 200, `lapelStyles` | yes | — |
| AC06 | storefront e2e: thứ tự món, `effectivePrice`, `inStock`, tổng; Gile ẩn; `[]` | yes | P3, P4 |
| AC07 | storefront e2e: 2 dòng đơn, tổng 3,8 tr, tồn 2→1, 4→3 | yes | — |
| AC08 | verify gate GREEN (lint, typecheck, tests, e2e, swagger, drift) | yes | — |

### 4.4 Scope

`check-scope` OK (35 planned, 0 shared). Không file ngoài plan; ba spec cũ thêm vào plan AC01, AC03 vì mock và ca Bộ vest cũ.

### 4.5 Requested changes

None.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Bộ vest chưa có trong danh sách, tìm kiếm Storefront (Q7) | medium | Ticket 122 |

## 6. Data left on shared environments

None (chỉ DB `be_demo_test` cục bộ).

## 7. Re-run

```bash
set -a && . ./.env.test && set +a
npx prisma migrate deploy --config prisma7.config.ts
npx vitest run src/modules/catalog/product
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/suits.e2e-spec.ts test/storefront/catalog/suits.e2e-spec.ts test/admin/catalog/products.e2e-spec.ts
```
