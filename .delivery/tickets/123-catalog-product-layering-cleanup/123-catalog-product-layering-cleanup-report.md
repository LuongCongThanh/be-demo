# 123-catalog-product-layering-cleanup: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [123-catalog-product-layering-cleanup](../../../docs/supporting/plan/tasks/done/123-catalog-product-layering-cleanup.md) — Dọn tầng và trùng lặp trong feature Product của Catalog |
| Code | `chore/123-product-layering-rework` — commits: `git log --oneline --grep "(123)"` |
| Date | 2026-12-20 |
| Mode | full (slices S1–S3) |
| Results | unit 1290/1290 · e2e 537/537 (6 skipped sẵn có) · real API — |

## 1. Summary

AC01–AC09 đạt, không AC nào bị chặn. Làm lại trên `dev` hiện tại thay PR #320 (conflict với 81/83/122). Service của Product trả bản ghi, controller gọi mapper; `ReadyToWearStatsService` thay `ready-to-wear-stats.util.ts`; kiểm đăng bán của 4 service gom vào `ProductPublishStateService`; `lockProduct`/`lockVariant` đổi thành `findById`/`findVariant(…, { lockForUpdate: true })`; 04-data-flows.md §1.1 ghi mọi thứ tự khoá của Sản phẩm. Hành vi và `openapi.json` không đổi; không assertion cũ nào bị sửa. Một test e2e chập chờn (TC-OFFER-007) được sửa theo yêu cầu người dùng.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Service không trả DTO; controller gọi mapper | `product.service.spec.ts`, `admin-product.service*.spec.ts`, `admin-product-image.service.spec.ts` (qua `testing/product-response-services.ts`), e2e `test/admin/catalog/products.e2e-spec.ts`, `test/storefront/catalog/products.e2e-spec.ts` (TC-LAYER-001) | be_demo_test | ✅ | `evidence/123-catalog-product-layering-cleanup/INDEX.md` (AC01) |
| AC02 | `ReadyToWearStatsService`, `ReadyToWearStats` trong `models/` | `ready-to-wear-stats.service.spec.ts:11,22,32` (TC-LAYER-002) | — | ✅ | INDEX (AC02) |
| AC03 | Bỏ `util` khỏi đuôi hợp lệ của `services/`, `controllers/` | `scripts/check-conventions.spec.ts` (test `.util.ts` trong services/controllers), `conventions:check` trên repo thật | — | ✅ | INDEX (AC03) |
| AC04 | Kiểm đăng bán một chỗ | `product-publish-state.service.spec.ts:32,40,50` (TC-LAYER-003); spec 4 service cũ (`admin-product.service-offering`, `admin-product-fabric`, `admin-suit`, lifecycle) đạt; e2e products, product-fabrics, suits, fabrics | be_demo_test | ✅ | INDEX (AC04) |
| AC05 | `Omit<…, keyof OfferingColumns>` | typecheck; `product-offering-input.spec.ts:5` | — | ✅ | INDEX (AC05-AC06) |
| AC06 | Đổi tên `product-offering-input{,.spec}.ts` | `product-offering-input.spec.ts:5` (TC-LAYER-004) chạy ở tên mới | — | ✅ | INDEX (AC05-AC06) |
| AC07 | Bỏ `export` của `toBespoke` | `product-offering.mapper.spec.ts` | — | ✅ | INDEX (AC07) |
| AC08 | `{ lockForUpdate: true }`; thứ tự khoá trong 04-data-flows.md | `admin-product.service-lifecycle.spec.ts:106` (TC-LAYER-005: khoá `products` trước lần đọc), `:248` (khoá `product_variants` trước lần ghi giá); `test/system/category-leaf-race.e2e-spec.ts`; doc §1.1 | be_demo_test | ✅ | INDEX (AC08) |
| AC09 | Không đổi hành vi | full `npm run test` (1290), full e2e (537, 6 skipped sẵn có), `openapi:write` không diff, lint, typecheck, conventions, boundaries, swagger (TC-LAYER-006) | be_demo_test | ✅ | INDEX (AC09), `logs/gate/verify/summary.md` |

Evidence index: `evidence/123-catalog-product-layering-cleanup/INDEX.md`. Look first: `docs/canonical/architecture/04-data-flows.md` §1.1 (thứ tự khoá, gồm rủi ro ngược chiều Vải ở mục 5).

### Verification

Gate: `.delivery/123-catalog-product-layering-cleanup/logs/gate/verify/summary.md` GATE GREEN (lần đầu đỏ ở `format:check`, đã chạy prettier); `verification.json`. Kết quả JSON: `logs/unit.json`, `logs/e2e.json`. E2E chạy trên `be_demo_test`. Spec cũ chỉ đổi phần dựng service (kiểu, tham số constructor, fake `findById` ghi khoá, `findFirst` của tx giả); không assertion nào đổi. Ngoại lệ được duyệt: TC-OFFER-007 (`product-images.e2e-spec.ts`) chọn ảnh theo id thay vì phần tử đầu của `rows()` không có thứ tự.

## 3. External requests

None.

## 4. Code review

Mode: parallel (hai worker mới, base `HEAD`, diff `.delivery/123-catalog-product-layering-cleanup/logs/review-{standards,spec}.diff`). Báo cáo: `logs/review-standards.md`, `logs/review-spec.md`. Một vòng sửa (`review-r1` GATE GREEN), verify chạy lại xanh.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | MEDIUM | `services/product-publish-state.service.ts` | Service mỏng (Middle Man nhẹ) | module-architecture §1 điều 3 | no change: thay 5 chỗ lặp, có I/O, có spec |
| S2 | LOW | `testing/product-response-services.ts` | Facade lặp cách controller gọi mapper; spec không qua controller | module-architecture `testing/` | reported: mục 5 #2 |
| S3 | LOW | `models/product-offering-input.ts` | Hàm đổi hình dạng, không phải luật | coding-style (`.mapper.ts`) | no change: tên theo ticket |
| S4 | LOW | `admin/mappers/admin-product-detail.mapper.ts`, `storefront/mappers/product-detail.mapper.ts` | Mapper mới không có spec riêng | code-quality (test) | reported: mục 5 #2 |
| S5 | LOW | `models/suit.rules.ts:62` | Alias `SuitStats = ReadyToWearStats`, hai tên một khái niệm | smell | fixed: xoá alias |

Smell (no change): bộ ba product/images/variants ở hai mapper; `{ ...page, data }` ở hai controller; tên `ReadyToWearStatsService.of`; `{ lockForUpdate?: boolean }` lặp như các module khác.

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `admin-product-variant.service.ts` (đổi giá) | Khoá `findVariant(…, { lockForUpdate: true })` không có test | AC08 | fixed: `admin-product.service-lifecycle.spec.ts:248` |
| P2 | missing | `admin-product.service.ts` `findOne` | Nhánh tắt Hàng có sẵn không có unit riêng | AC02 | reported: spec cũ, e2e products phủ |
| P3 | possibly wrong | `admin-product-variant.service.ts` | `findVariant` lock thêm một lần đọc bị bỏ | AC08, AC09 | no change: khoá và thứ tự như cũ |
| P4 | unverified | 04-data-flows.md §1.1 hàng Ẩn Vải | Chưa đối chiếu `fabric.service` | AC08 | no change: main session đối chiếu `fabric/services/fabric.service.ts:44-54` |

Không scope creep; không assertion cũ nào bị sửa (P2–P4 xác nhận ngữ nghĩa khoá và bỏ qua Sản phẩm không `ACTIVE` giữ kết quả).

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | spec service cũ qua facade, e2e products admin/storefront (response không đổi); boundaries | yes | S2, S4 |
| AC02 | `ready-to-wear-stats.service.spec.ts:11,22,32` (`toEqual` kết quả, không gọi tồn) | yes | P2 |
| AC03 | `check-conventions.spec.ts` test `.util.ts` (`toEqual` hai lỗi R7), `conventions:check` | yes | — |
| AC04 | `product-publish-state.service.spec.ts:32,40,50`; spec 4 service cũ | yes | — |
| AC05 | typecheck | yes | chỉ kiểu |
| AC06 | `product-offering-input.spec.ts:5` ở tên mới | yes | — |
| AC07 | `product-offering.mapper.spec.ts`, typecheck | yes | — |
| AC08 | lifecycle spec `:106`, `:248` (SQL `FOR UPDATE`, thứ tự gọi); race e2e; doc §1.1 | yes | — |
| AC09 | full unit 1290, full e2e 537, openapi không diff, gate verify | yes | — |

### 4.4 Scope

`check-scope` OK (planned 35, requested 1, plumbing 12, shared 0). Ngoài plan: `src/modules/catalog/README.md` (link file đổi tên), spec cũ chỉ đổi phần dựng service.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-20 | Sửa test chập chờn TC-OFFER-007 trong ticket này | `test/admin/catalog/product-images.e2e-spec.ts` | 4/4 lần chạy đạt |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Có sẵn trước ticket: thay danh sách Vải / đăng bán May đo khoá `products` → `fabrics FOR SHARE`, ẩn Vải khoá `fabrics` → `products`. Chạy cùng lúc trên cùng cặp có thể deadlock (PostgreSQL huỷ một giao dịch, trả 500). Ghi trong 04-data-flows.md §1.1; không sửa vì AC09 | medium | Ticket mới |
| 2 | Controller và hai mapper chi tiết mới không có spec trực tiếp; spec service đi qua facade `testing/product-response-services.ts`, e2e phủ response | low | — |

## 6. Data left on shared environments

None. E2E chỉ dùng `be_demo_test` và tự dọn.

## 7. Re-run

```bash
set -a && . ./.env.test && set +a
npx vitest run src/modules/catalog scripts/check-conventions.spec.ts
npx vitest run --config vitest.config.e2e.ts test/admin/catalog test/storefront/catalog test/system/category-leaf-race.e2e-spec.ts
npm run openapi:write && git diff --exit-code docs/openapi/openapi.json
```
