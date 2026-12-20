# 83-suits: Plan

Spec: [83-suits-spec.md](83-suits-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC05 | schema, migration, `suit.rules.ts`, `product-offering.rules.ts`, `admin-suit.service.ts`, `admin-suit-component.controller.ts`, repos | `suit.rules.spec.ts`, `product-offering.rules.spec.ts`, `admin-suit.service.spec.ts`, TC-SUIT-001..004, TC-SUIT-006 | — | — |
| S2 | AC04 | `admin-suit.service.ts`, `admin-product.service.ts`, `admin-product-variant.service.ts`, `prisma-suit-component.repository.ts` | `admin-suit.service.spec.ts`, TC-SUIT-005 | — | S1 |
| S3 | AC06, AC07, AC08 | `product.service.ts`, `storefront-suit.service.ts`, storefront repo, DTOs, OpenAPI, docs | `suit.rules.spec.ts` (giá tổng), TC-SUIT-007, TC-SUIT-008 | — | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `prisma/schema/schema.prisma`, `prisma/migrations/20261220100000_suit_components/migration.sql` (new) | model `SuitComponent` → `suit_components`; CHECK loại; quan hệ trên `Product` | — | — |
| AC01 | `src/modules/catalog/product/models/suit.rules.ts` (new) | `assertSuitComponents` (loại, số lượng, Giới tính), `SuitComponentState`, `SUIT_COMPONENT_TYPES` | message tiếng Anh | 400 |
| AC01 | `src/modules/catalog/product/services/contracts/suit-component.repository.ts`, `src/modules/catalog/product/data/prisma-suit-component.repository.ts` (new) | list, replace, khoá món `FOR SHARE`, khoá Bộ vest dùng món, món đang liên kết? | — | — |
| AC01 | `src/modules/catalog/product/services/admin-suit.service.ts` (new), `src/modules/catalog/product/admin/controllers/admin-suit-component.controller.ts` (new), `src/modules/catalog/product/admin/dto/set-suit-components.dto.ts` (new) | `PUT /admin/products/:id/suit-components` | — | `[]` xoá hết |
| AC01 | `src/modules/catalog/product/services/admin-product-variant.service.ts` | 400 khi tạo Biến thể cho Bộ vest (khoá Sản phẩm) | — | 400 |
| AC01 | `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/admin-product.service-garment.spec.ts`, `src/modules/catalog/product/services/admin-product.service-lifecycle.spec.ts`, `src/modules/catalog/product/services/admin-product.service-offering.spec.ts` | chặn đổi Loại trang phục/Giới tính (Q5); admin detail `suitComponents`; mock Prisma thêm bảng `suit_components` | — | 400 |
| AC01 | `src/modules/catalog/product/admin/dto/product-detail-response.dto.ts`, `src/modules/catalog/product/services/contracts/product.repository.ts`, `src/modules/catalog/product/data/prisma-product.repository.ts` | `findWithDetails` + `suitComponents`; `publishCounts` nạp trạng thái món | — | — |
| AC01 | `src/modules/catalog/catalog.module.ts`, `src/modules/catalog/product/testing/product-test-services.ts`, `test/support/catalog-fixtures.ts` | đăng ký provider; fixture dọn `suit_components`, `suit()` | — | — |
| AC02 | `src/modules/catalog/product/models/product-offering.rules.ts` | `PublishState.suitComponents`; nhánh Bộ vest của Hàng có sẵn thay Biến thể + cân nặng | — | — |
| AC03 | `test/admin/catalog/products.e2e-spec.ts` | đăng bán qua `assertPublishState` hiện có; ca Bộ vest cũ (có Biến thể) đổi sang liên kết món | — | 400 |
| AC04 | `src/modules/catalog/product/services/admin-suit.service.ts`, `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts` | `assertSuitsStillPublishable(componentId)` sau mỗi lần ghi đổi điều kiện Hàng có sẵn của món (Q9) | — | 400 |
| AC05 | — | đã có; chỉ test | — | — |
| AC06 | `src/modules/catalog/product/services/storefront-suit.service.ts` (new), `src/modules/catalog/product/services/product.service.ts`, `src/modules/catalog/product/services/contracts/product-storefront.repository.ts`, `src/modules/catalog/product/data/prisma-product-storefront.repository.ts` | nạp món đang bán, Giá áp dụng, `inStock`; `readyToWear` tổng (Q3) | — | `[]` (Q8) |
| AC06 | `src/modules/catalog/product/storefront/dto/storefront-product-detail-response.dto.ts` | DTO `suitComponents` (cùng file với DTO Biến thể để tránh import vòng) | — | — |
| AC07 | — | Giỏ hàng, Tính thử, Đơn hàng không đổi; chỉ e2e | — | — |
| AC08 | `docs/openapi/openapi.json`, `docs/canonical/architecture/11-database.md`, `docs/canonical/adr/0020-suit-links-products-and-cart-holds-only-variants.md`, `docs/canonical/architecture/modules/catalog.md`, `src/modules/catalog/README.md`, `docs/supporting/plan/tasks/done/122-storefront-offering-listing.md` | Contract; ADR 0020 ghi phần đã có (vẫn `partial` vì danh sách ở ticket 122); bảng `suit_components`; ghi Q7 cho ticket 122 | — | — |

Shared files (G1 approves each): none (`sharedPaths` trống).

## 2. Tests per AC

Test design: `.delivery/83-suits/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/product/models/suit.rules.spec.ts`: bảng loại × số lượng × Giới tính<br>`test/admin/catalog/suits.e2e-spec.ts`: TC-SUIT-001 PUT đúng, admin detail trả món; TC-SUIT-002 Sơ mi, Bộ vest, hai Áo vest, 4 id, khác Giới tính, id lạ, đích không phải Bộ vest → 400; TC-SUIT-003 thêm Biến thể vào Bộ vest, đổi loại/Giới tính món đang liên kết, đổi sang Bộ vest khi có Biến thể → 400 | — | — | — |
| AC02 | `src/modules/catalog/product/models/product-offering.rules.spec.ts`: bảng quyết định Áo vest × Quần âu; không cần cân nặng, Biến thể<br>`test/admin/catalog/suits.e2e-spec.ts`: TC-SUIT-004 | — | — | — |
| AC03 | `src/modules/catalog/product/services/admin-suit.service.spec.ts`: lưu liên kết thiếu món ở Nháp<br>`test/admin/catalog/suits.e2e-spec.ts`: TC-SUIT-004 Nháp thiếu món lưu được; đăng bán chỉ Hàng có sẵn thiếu Quần âu / Áo vest Nháp → 400; đủ món, 2 ảnh Bộ vest → 400; 3 ảnh, không cân nặng → 200 | — | — | — |
| AC04 | `src/modules/catalog/product/services/admin-suit.service.spec.ts`: Bộ vest mất hợp lệ → 400, còn May đo → cho<br>`test/admin/catalog/suits.e2e-spec.ts`: TC-SUIT-005 archive Quần âu, tắt Hàng có sẵn Áo vest, archive Biến thể cuối Áo vest → 400; còn May đo → 200; archive Gile → 200 | — | — | — |
| AC05 | `src/modules/catalog/product/models/product-offering.rules.spec.ts`: Bộ vest chỉ May đo hợp lệ<br>`test/admin/catalog/suits.e2e-spec.ts`: TC-SUIT-006 Bộ vest chỉ May đo đăng bán được; chi tiết có `lapelStyles` | — | — | — |
| AC06 | `src/modules/catalog/product/models/suit.rules.spec.ts`: giá tổng min/max, `inStock`<br>`test/storefront/catalog/suits.e2e-spec.ts`: TC-SUIT-007 chi tiết trả món, Biến thể, Giá khuyến mãi, `inStock`; Gile archive bị ẩn; Áo vest không hợp lệ → `[]` | — | — | — |
| AC07 | `test/storefront/catalog/suits.e2e-spec.ts`: TC-SUIT-008 thêm Biến thể Áo vest + Quần âu vào Giỏ hàng, Tính thử, COD; hai dòng đơn, tổng = tổng giá, tồn trừ từng Biến thể | — | — | — |
| AC08 | gate `script:swagger`, `lint`, `typecheck`, `tests`, `e2e`, `script:migrate-drift` | — | — | — |

E2E files: `test/admin/catalog/suits.e2e-spec.ts` (TC-SUIT-001..006), `test/storefront/catalog/suits.e2e-spec.ts` (TC-SUIT-007, 008).

## 3. Test data (capability `real-api`)

Capability off.

## 4. Shared-environment writes (approved at G1)

None. E2E dùng DB `be_demo_test` cục bộ.

## 5. External requests

None.

## 6. Test → evidence map

`.delivery/83-suits/evidence-map.json`: mỗi TC-SUIT-00x → AC của nó; AC08 → `step:script:swagger`.
