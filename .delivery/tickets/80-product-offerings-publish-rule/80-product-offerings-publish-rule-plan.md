# 80-product-offerings-publish-rule: Plan

Spec: [80-product-offerings-publish-rule-spec.md](80-product-offerings-publish-rule-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC04, AC08, AC09, AC10, AC11 | migration, schema, `product.model.ts`, DTO, mapper, image service | `product-offering.mapper.spec.ts`, `admin-product-image.service.spec.ts` | TC-OFFER-001..004, TC-OFFER-012 | — |
| S2 | AC02, AC03, AC05, AC06, AC07 | `product-offering.rules.ts`, product/variant/image service, `scripts/product-image-audit.ts` | `product-offering.rules.spec.ts`, `admin-product.service-offering.spec.ts`, `product-image-audit.spec.ts` | TC-OFFER-005..009 | S1 |
| S3 | AC12, AC13, AC14 | `product-search.query.ts`, storefront DTO, OpenAPI | `product.service.spec.ts` | TC-OFFER-010, TC-OFFER-011, TC-OFFER-013, TC-OFFER-014 | S1, S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `prisma/schema/schema.prisma`, `prisma/migrations/20261218100000_product_offerings/migration.sql`, `src/modules/catalog/product/models/product.model.ts`, `src/modules/catalog/product/services/contracts/product.repository.ts`, `src/modules/catalog/product/data/prisma-product.repository.ts` | 2 cờ bool, `bespoke_price_from` BigInt? CHECK > 0 | — | — |
| AC04 | `prisma/schema/schema.prisma`, migration, `create-product.dto.ts`, `update-product.dto.ts`, `src/modules/catalog/models/purchasable-variant.model.ts`, `src/modules/catalog/data/prisma-purchasable-variant.repository.ts` | `weight_grams` nullable, CHECK > 0 khi có; Biến thể không cân nặng không mua được | — | — |
| AC08 | migration, `create-image.dto.ts`, `update-image.dto.ts`, `admin-product-image.service.ts`, `prisma-product-image.repository.ts`, `contracts/product-image.repository.ts`, `image-response.dto.ts`, `data/product-prisma.ts` (ảnh chung xếp đầu) | `color_id` nullable; unique một ảnh chính `(product_id) WHERE is_primary AND color_id IS NULL`; `demotePrimary` theo nhóm null | — | — |
| AC09 | `src/modules/catalog/product/api/mappers/product-offering.mapper.ts`, `product.service.ts`, `services/ready-to-wear-stats.util.ts` (mới), `testing/product-test-services.ts` | `inStock` = ≥ 1 Biến thể `active` có tồn > 0 (`InventoryService`); chỉ khi bật Hàng có sẵn | — | — |
| AC10 | migration | backfill `ready_to_wear_enabled = true`, `bespoke_enabled = false` | — | — |
| AC11 | `product-offering.mapper.ts`, `product-response.dto.ts`, `product-offering-response.dto.ts` (mới), `product-detail-response.dto.ts`, `storefront-product-detail-response.dto.ts`, `admin-product.controller.ts`, `create-product.dto.ts`, `offering-input.dto.ts` (mới), `models/product-offering-input.rules.ts` (mới), `product-offering-input.rules.spec.ts` (mới), `package.json` | khối `readyToWear`, `bespoke` (Q1); `variants: []` hợp lệ | — | — |
| AC02 | `models/product-offering.rules.ts` (mới), `admin-product.service.ts`, `admin-product-variant.service.ts`, `contracts/product.repository.ts`, `prisma-product.repository.ts`, `product-garment.rules.ts`, `admin-product.service-lifecycle.spec.ts`, `admin-product.service-garment.spec.ts` | `assertPublishable` gộp BR-CAT-20/22 ở `transition`, `update`, archive Biến thể | message tiếng Anh | 400 |
| AC03 | `create-product.dto.ts`, `update-product.dto.ts`, `product-offering.rules.ts` | `assertOfferingSelected` (≥ 1 bật, Q3) khi tạo và sửa | message tiếng Anh | 400 |
| AC05 | `product-offering.rules.ts`, `admin-product.service.ts`, `admin-product-image.service.ts`, `contracts/product-image.repository.ts` | ≥ 3 ảnh khi sang `active`; xoá ảnh theo Q12 | message tiếng Anh | 400 |
| AC06 | `admin-product.service.ts` | không đổi code; test hồi quy | — | — |
| AC07 | `scripts/product-image-audit.ts` (mới), `scripts/product-image-audit.spec.ts` (mới), `scripts/git-policy.mjs`, `docs/canonical/architecture/08-operations.md` | liệt kê Sản phẩm `active`/`archived` < 3 ảnh; exit 1 khi có | — | — |
| AC12 | `src/modules/catalog/product/data/product-search.query.ts`, `models/product-search.ts`, `prisma-product-storefront.repository.ts`, `product-list-item-response.dto.ts`, `product.service.ts` | LEFT JOIN Biến thể; giá = Giá áp dụng hoặc Giá từ (Q10) | — | danh sách rỗng giữ `data: []` |
| AC13 | `docs/openapi/openapi.json`, `docs/canonical/architecture/11-database.md`, `docs/canonical/adr/0019-product-lifecycle-with-toggled-offerings.md`, `src/modules/catalog/README.md` | sinh OpenAPI; cập nhật bảng và trạng thái ADR | — | — |
| AC14 | `prisma/seed.ts`, `test/support/catalog-fixtures.ts` | fixture đủ 3 ảnh khi cần `active` | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `test/support/catalog-fixtures.ts` | e2e đăng bán cần 3 ảnh | chữ ký cũ giữ; thêm tham số tuỳ chọn | e2e catalog, cart, checkout |

## 2. Tests per AC

Test design: `.delivery/80-product-offerings-publish-rule/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `admin-product.service-offering.spec.ts`: tạo lưu hai cờ và Giá từ<br>`test/admin/catalog/products.e2e-spec.ts`: TC-OFFER-001 tạo/sửa trả `readyToWear`, `bespoke`; Giá từ 0 → 400, 1 nhận | — | — | — |
| AC04 | `src/modules/catalog/data/prisma-purchasable-variant.repository.spec.ts`: Biến thể không cân nặng không mua được<br>`test/admin/catalog/products.e2e-spec.ts`: TC-OFFER-002 Nháp không cân nặng lưu, `weightGrams: null` | — | — | — |
| AC08 | `src/modules/catalog/product/services/admin-product-image.service.spec.ts`: ảnh chính nhóm chung tách nhóm màu<br>`test/admin/catalog/product-images.e2e-spec.ts`: TC-OFFER-003 ảnh không màu tạo, đọc, đặt ảnh chính | — | — | — |
| AC09 | `product-offering.mapper.spec.ts`: `inStock` false khi mọi Biến thể hết; chỉ May đo không nhãn<br>`test/storefront/catalog/products.e2e-spec.ts`: TC-OFFER-004 chi tiết công khai `inStock` theo tồn | — | — | — |
| AC10 | `test/system/catalog/product-offerings-migration.e2e-spec.ts`: TC-OFFER-012 sau migration bật Hàng có sẵn, giữ status và ảnh | — | — | — |
| AC11 | `product-offering.mapper.spec.ts`: hai khối đúng Q1<br>`test/admin/catalog/products.e2e-spec.ts`: TC-OFFER-001 chỉ May đo trả `variants: []` | — | — | — |
| AC02 | `product-offering.rules.spec.ts`: bảng quyết định Hàng có sẵn × May đo<br>`test/admin/catalog/products.e2e-spec.ts`: TC-OFFER-005 chỉ May đo đăng bán; tắt Phương thức bán cuối, archive Biến thể cuối, xoá cân nặng/Giá từ → 400 | — | — | — |
| AC03 | `product-offering.rules.spec.ts`: tắt cả hai → 400<br>`test/admin/catalog/products.e2e-spec.ts`: TC-OFFER-006 Nháp thiếu cân nặng/Phom/Biến thể/ảnh lưu; giá trị sai → 400 | — | — | — |
| AC05 | `product-offering.rules.spec.ts`: biên 2/3 ảnh<br>`test/admin/catalog/products.e2e-spec.ts`: TC-OFFER-007 0/1/2 ảnh → 400; 3 ảnh chung hoặc theo màu đăng được; tồn 0 đăng được | — | — | — |
| AC06 | `admin-product.service-offering.spec.ts`: archive không xoá ảnh<br>`test/admin/catalog/products.e2e-spec.ts`: TC-OFFER-008 archive rồi mở bán lại giữ ảnh | — | — | — |
| AC07 | `scripts/product-image-audit.spec.ts`: liệt kê đúng, exit 1 khi có, exit 0 khi sạch<br>`test/system/catalog/product-image-audit.e2e-spec.ts`: TC-OFFER-009 script trên DB test | — | — | — |
| AC12 | `src/modules/catalog/product/services/product.service.spec.ts`: mục danh sách có hai khối<br>`test/storefront/catalog/products.e2e-spec.ts`: TC-OFFER-010 chỉ May đo có trong danh sách, mất khi lọc size/màu; TC-OFFER-011 lọc/sắp giá đúng cả hai loại | — | — | — |
| AC13 | bước gate `script:swagger`: TC-OFFER-013 OpenAPI sinh lại khớp code | — | — | — |
| AC14 | bước gate `lint`, `typecheck`, `tests`, `e2e`, `prisma migrate diff`: TC-OFFER-014 repo đạt, schema không lệch | — | — | — |


## 3. Test data (capability `real-api`)

Tắt.

## 4. Shared-environment writes (approved at G1)

Không có.

## 5. External requests

Không có.

## 6. Test → evidence map

`evidence-map.json`: TC id → AC.
