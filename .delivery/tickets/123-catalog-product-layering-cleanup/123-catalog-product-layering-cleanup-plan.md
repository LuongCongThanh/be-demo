# 123-catalog-product-layering-cleanup: Plan

Spec: [123-catalog-product-layering-cleanup-spec.md](123-catalog-product-layering-cleanup-spec.md) (decisions and questions: spec section 5). Mode: full.

`P` = `src/modules/catalog/product`. Tham khảo: PR #320 (`origin/chore/123-catalog-product-layering-cleanup`), không cherry-pick vì code đã đổi ở Ticket 81, 83, 122.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC07 | `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/product.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts`, `src/modules/catalog/product/services/admin-product-image.service.ts`, `src/modules/catalog/product/services/ready-to-wear-stats.service.ts`, `src/modules/catalog/product/services/ready-to-wear-stats.util.ts`, `src/modules/catalog/product/models/ready-to-wear-stats.ts`, `src/modules/catalog/product/api/mappers/product-offering.mapper.ts`, `src/modules/catalog/product/admin/controllers/admin-product.controller.ts`, `src/modules/catalog/product/storefront/controllers/product.controller.ts`, `src/modules/catalog/product/storefront/mappers/product-list-item.mapper.ts`, `src/modules/catalog/product/storefront/mappers/product-detail.mapper.ts`, `src/modules/catalog/product/admin/mappers/admin-product-detail.mapper.ts`, `src/modules/catalog/product/models/product-detail.ts`, `src/modules/catalog/product/testing/product-response-services.ts`, `src/modules/catalog/product/models/suit.rules.ts`, `src/modules/catalog/catalog.module.ts`, `src/modules/catalog/product/testing/product-test-services.ts` | `product.service.spec.ts`, `admin-product.service*.spec.ts`, `admin-product-image.service.spec.ts`, `product-offering.mapper.spec.ts` | — | — |
| S2 | AC04, AC05, AC06 | `src/modules/catalog/product/services/product-publish-state.service.ts`, `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts`, `src/modules/catalog/product/services/admin-product-fabric.service.ts`, `src/modules/catalog/product/services/admin-suit.service.ts`, `src/modules/catalog/product/models/product-offering-input.ts`, `src/modules/catalog/product/models/product-offering-input.spec.ts`, `src/modules/catalog/product/models/product-offering-input.rules.ts`, `src/modules/catalog/product/models/product-offering-input.rules.spec.ts`, `src/modules/catalog/product/admin/dto/offering-input.dto.ts`, `src/modules/catalog/catalog.module.ts`, `src/modules/catalog/product/testing/product-test-services.ts` | `product-publish-state.service.spec.ts`, `admin-product.service-offering.spec.ts`, `admin-product-fabric.service.spec.ts`, `admin-suit.service.spec.ts`, `product-offering-input.spec.ts` | — | S1 |
| S3 | AC03, AC08, AC09 | `scripts/check-conventions.ts`, `scripts/check-conventions.spec.ts`, `src/modules/catalog/product/services/contracts/product.repository.ts`, `src/modules/catalog/product/data/prisma-product.repository.ts`, `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts`, `src/modules/catalog/product/services/admin-product-image.service.ts`, `src/modules/catalog/product/services/admin-product-fabric.service.ts`, `src/modules/catalog/product/services/admin-suit.service.ts`, `docs/canonical/architecture/04-data-flows.md` | `scripts/check-conventions.spec.ts`, `admin-product.service-lifecycle.spec.ts`, specs của các service khoá | — | S1, S2 |

Đóng Ticket (phase 6): `docs/supporting/plan/README.md`, `docs/supporting/plan/tasks/done/123-catalog-product-layering-cleanup.md`, link ở `tasks/done/80-product-offerings-publish-rule.md`, `tasks/done/122-storefront-offering-listing.md`, `src/modules/catalog/README.md`.

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | 4 service Product; mapper `api/`, `storefront/`; 2 controller; `catalog.module.ts`; `testing/product-test-services.ts` | Service trả kiểu thuần (`Product`, `ProductWithDetails`, Biến thể, ảnh, tuỳ chọn May đo); controller gọi `toProductResponse`, `toVariantResponse`, `toImageResponse`, mapper Vải và Kiểu ve/cổ (Q5) | — | Giữ nguyên lỗi |
| AC02 | `services/ready-to-wear-stats.service.ts` (mới), `models/ready-to-wear-stats.ts` (mới), xoá `services/ready-to-wear-stats.util.ts` | Service nhỏ gọi `InventoryService.getAvailability`; `ReadyToWearStats` vào `models/` | — | Giữ giá, tồn |
| AC03 | `scripts/check-conventions.ts`, `.spec.ts` | Bỏ `util` khỏi hậu tố nhận ở `services/` và `controllers/` | — | Lỗi convention |
| AC04 | `services/product-publish-state.service.ts` (mới) + 4 service | Một chỗ: `isPublishable`/`assertPublishable` sau `publishCounts`; giữ khoá `FOR SHARE` Vải và hành vi Q1 | Thông báo cũ | Giữ nguyên |
| AC05 | `admin-product.service.ts` | `Omit<…, 'slug' \| keyof OfferingColumns>` | — | Chỉ kiểu |
| AC06 | `git mv` `models/product-offering-input.rules{,.spec}.ts` → `models/product-offering-input{,.spec}.ts` | Sửa import | — | — |
| AC07 | `api/mappers/product-offering.mapper.ts` | Bỏ `export` của `toBespoke` | — | — |
| AC08 | Port + adapter Product; 6 service gọi khoá; `04-data-flows.md` | `findById(id, { lockForUpdate: true })`, `findVariant(…, { lockForUpdate: true })` thay `lockProduct`/`lockVariant` (Q2); ghi thứ tự khoá (Q4) | — | Giữ lỗi ngoài giao dịch |
| AC09 | — | Full gate, `openapi.json` không đổi | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `scripts/check-conventions.ts` | Luật tên file nằm ở script chung | Các hậu tố khác giữ nguyên | `npm run conventions:check`, CI |
| `docs/canonical/architecture/04-data-flows.md` | Nơi ghi thứ tự khoá của mọi module | Nội dung cũ giữ nguyên, thêm mục Catalog | Tài liệu |

## 2. Tests per AC

Test design: `.delivery/123-catalog-product-layering-cleanup/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/product/services/product.service.spec.ts`: chi tiết trả kiểu thuần; `test/admin/catalog/products.e2e-spec.ts`, `test/storefront/catalog/products.e2e-spec.ts`: response không đổi; TC-LAYER-001: response Admin, Storefront giữ nguyên | — | — | — |
| AC02 | `src/modules/catalog/product/services/ready-to-wear-stats.service.spec.ts`: giá, tồn từ Biến thể ACTIVE; tắt Hàng có sẵn → không gọi tồn; TC-LAYER-002: chi tiết có `readyToWear` như cũ | — | — | — |
| AC03 | `scripts/check-conventions.spec.ts`: `.util.ts` trong `services/`, `controllers/` bị báo | — | — | — |
| AC04 | `src/modules/catalog/product/services/product-publish-state.service.spec.ts`: đủ / thiếu điều kiện; Sản phẩm không ACTIVE bỏ qua; TC-LAYER-003: đăng bán, archive Biến thể, ẩn Vải, đổi món Bộ vest như cũ | — | — | — |
| AC05 | `src/modules/catalog/product/models/product-offering-input.spec.ts`: đổi input sang cột | — | — | — |
| AC06 | `src/modules/catalog/product/models/product-offering-input.spec.ts`: file mới chạy; TC-LAYER-004: import mới | — | — | — |
| AC07 | `src/modules/catalog/product/api/mappers/product-offering.mapper.spec.ts`: `bespoke` không đổi | — | — | — |
| AC08 | `src/modules/catalog/product/services/admin-product.service-lifecycle.spec.ts`: khoá trước khi kiểm; TC-LAYER-005: race e2e hiện có (`test/system/`) đạt | — | — | — |
| AC09 | Full `npm test`, `npm run test:e2e`; TC-LAYER-006: `openapi.json` không đổi (`git diff --exit-code`) | — | — | — |

## 3. Test data (capability `real-api`)

Tắt.

## 4. Shared-environment writes (approved at G1)

Không.

## 5. External requests

Không.

## 6. Test → evidence map

`.delivery/123-catalog-product-layering-cleanup/evidence-map.json`: file spec → AC; `step:script:conventions` → AC03; `step:cap:boundaries`, `step:script:swagger` → AC09.
