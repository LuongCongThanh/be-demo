# 122-storefront-offering-listing: Plan

Spec: [122-storefront-offering-listing-spec.md](122-storefront-offering-listing-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC05 | `product-search.query.ts`, `ready-to-wear-prices.query.ts`, `product-search.ts`, storefront repo | `product-search.query.spec.ts` | TC-LIST-001..003, TC-LIST-005 | — |
| S2 | AC04, AC06, AC07 | `storefront-product-list.service.ts` (new), controller, `product.service.ts`, list DTO, OpenAPI, docs | `product-search.spec.ts` (còn hàng), `storefront-product-list.service.spec.ts` | TC-LIST-004, e2e danh sách cũ | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/product/data/product-search.query.ts`, `src/modules/catalog/product/data/ready-to-wear-prices.query.ts` (new) | CTE giá Hàng có sẵn từng Sản phẩm (Biến thể `ACTIVE` khi bật, không phải Bộ vest); LEFT JOIN; giá danh sách = giá Hàng có sẵn, không có thì Giá từ khi bật May đo; không có giá nào thì không hiện | — | danh sách rỗng như cũ |
| AC01 | `src/modules/catalog/product/models/product-search.ts`, `src/modules/catalog/product/data/prisma-product-storefront.repository.ts` | `PricedProduct` thêm giá Hàng có sẵn (nullable) và nhóm id Biến thể để tính còn hàng | — | — |
| AC02 | `src/modules/catalog/product/data/product-search.query.ts` | EXISTS size/màu chỉ trên Biến thể `ACTIVE` của Sản phẩm bật Hàng có sẵn (Q5) | — | — |
| AC03 | `src/modules/catalog/product/data/product-search.query.ts` | lọc `minPrice`/`maxPrice`, sắp giá theo giá danh sách; `onSale`, `discount_desc` theo Biến thể đang bán | — | — |
| AC05 | `src/modules/catalog/product/data/product-search.query.ts`, `src/modules/catalog/product/data/ready-to-wear-prices.query.ts` (new) | CTE món đang bán (luật `isReadyToWearSellable`: `ACTIVE`, bật Hàng có sẵn, cân nặng, Phom, ≥ 1 Biến thể `ACTIVE`); Bộ vest cần Áo vest và Quần âu; tổng min, max, Giá bán thấp nhất | — | — |
| AC04 | `src/modules/catalog/product/services/storefront-product-list.service.ts` (new), `src/modules/catalog/product/storefront/mappers/product-list-item.mapper.ts` (new), `src/modules/catalog/product/models/product-search.ts`, `src/modules/catalog/product/storefront/controllers/product.controller.ts`, `src/modules/catalog/product/services/product.service.ts`, `src/modules/catalog/catalog.module.ts`, `src/modules/catalog/product/testing/product-test-services.ts` | tách `findAll` khỏi `ProductService` (194 dòng); một lần `getAvailability` mỗi trang; `readyToWear` qua `toProductResponse` | — | `inStock` `null` khi Hàng có sẵn tắt |
| AC04 | `src/modules/catalog/product/storefront/dto/product-list-item-response.dto.ts` | mô tả mới cho `minPrice`, `maxPrice`, `minRegularPrice`, `maxDiscountPercent` (Q1) | — | — |
| AC06 | `src/modules/catalog/product/data/product-search.query.spec.ts`: danh mục, giới tính, `q` vẫn bind như cũ<br>`test/storefront/catalog/products.e2e-spec.ts` | chỉ sửa assert cũ dựa vào `readyToWear` `null` giữ chỗ (nếu có) | — | — |
| AC07 | `docs/openapi/openapi.json`, `docs/canonical/architecture/modules/catalog.md`, `src/modules/catalog/README.md`, `docs/canonical/business/09-module-activity-flows.md` | Contract; tài liệu danh sách gồm Sản phẩm chỉ May đo, Bộ vest | — | — |

Shared files (G1 approves each): none (`sharedPaths` trống).

## 2. Tests per AC

Test design: `.delivery/122-storefront-offering-listing/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/product/data/product-search.query.spec.ts`: Sản phẩm có mặt khi có giá Hàng có sẵn hoặc Giá từ<br>`test/storefront/catalog/product-offering-listing.e2e-spec.ts`: TC-LIST-001 Sản phẩm chỉ May đo có trong danh sách và `q`; giá danh sách = Giá từ; `readyToWear` null; Nháp không hiện | — | — | — |
| AC02 | `src/modules/catalog/product/data/product-search.query.spec.ts`: điều kiện size/màu chỉ trên Biến thể của Sản phẩm bật Hàng có sẵn<br>`test/storefront/catalog/product-offering-listing.e2e-spec.ts`: TC-LIST-002 lọc `size`, `color` loại Sản phẩm chỉ May đo và Sản phẩm tắt Hàng có sẵn còn Biến thể; Hàng có sẵn khớp vẫn hiện | — | — | — |
| AC03 | `src/modules/catalog/product/data/product-search.query.spec.ts`: lọc, sắp theo giá danh sách; giá trị `minPrice`/`maxPrice` được bind<br>`test/storefront/catalog/product-offering-listing.e2e-spec.ts`: TC-LIST-003 `minPrice`/`maxPrice` và `price_asc`/`price_desc` xếp đúng giữa Giá từ, Giá áp dụng (có Giá khuyến mãi), Sản phẩm có cả hai (Q6), bật Hàng có sẵn hết Biến thể (Q4) | — | — | — |
| AC04 | `src/modules/catalog/product/models/product-search.spec.ts`: còn hàng theo nhóm (Sản phẩm thường, Bộ vest, rỗng)<br>`src/modules/catalog/product/services/storefront-product-list.service.spec.ts`: một lần gọi tồn mỗi trang<br>`test/storefront/catalog/product-offering-listing.e2e-spec.ts`: TC-LIST-004 `minPrice`, `maxPrice` theo Giá áp dụng; `inStock` đúng tồn khả dụng; tắt Hàng có sẵn → `null` | — | — | — |
| AC05 | `src/modules/catalog/product/data/product-search.query.spec.ts`: Bộ vest cần Áo vest và Quần âu đang bán, giá là tổng<br>`test/storefront/catalog/product-offering-listing.e2e-spec.ts`: TC-LIST-005 Bộ vest hợp lệ có trong danh sách, tìm kiếm, giá = tổng; Bộ vest Hàng có sẵn không hợp lệ còn May đo → Giá từ; lọc size loại Bộ vest (Q2) | — | — | — |
| AC06 | `test/storefront/catalog/products.e2e-spec.ts`: e2e US-101, US-102, US-103 hiện có vẫn đạt | — | — | — |
| AC07 | gate `script:swagger`, `lint`, `typecheck`, `tests`, `e2e` | — | — | — |

E2E files: `test/storefront/catalog/product-offering-listing.e2e-spec.ts` (TC-LIST-001..005), `test/storefront/catalog/products.e2e-spec.ts` (hồi quy).

## 3. Test data (capability `real-api`)

Capability off.

## 4. Shared-environment writes (approved at G1)

None. E2E dùng DB `be_demo_test` cục bộ; mỗi test lọc theo tiền tố tên riêng để không lẫn dữ liệu.

## 5. External requests

None.

## 6. Test → evidence map

`.delivery/122-storefront-offering-listing/evidence-map.json`: TC-LIST-001..005 → AC01..AC05; e2e `products.e2e-spec.ts` → AC06; `step:script:swagger` → AC07.
