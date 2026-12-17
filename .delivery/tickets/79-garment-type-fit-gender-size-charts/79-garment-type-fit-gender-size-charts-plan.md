# 79-garment-type-fit-gender-size-charts: Plan

Spec: [79-garment-type-fit-gender-size-charts-spec.md](79-garment-type-fit-gender-size-charts-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC04 | migration, `product.model.ts`, `product-garment.rules.ts`, `admin-product.service.ts`, DTO, repository | `product-garment.rules.spec.ts`, `admin-product.service-garment.spec.ts` | TC-GARMENT-001..006 | — |
| S2 | AC05, AC06, AC07 | migration, `catalog/size-chart/**`, `catalog.module.ts`, BR-CAT-23, `11-database.md` | `size-chart.rules.spec.ts`, `size-chart.service.spec.ts` | TC-SIZECHART-001..006 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `prisma/schema/enums.prisma`, `prisma/schema/schema.prisma`, `prisma/migrations/20261217100000_product_garment_type_fit/migration.sql` | Enum `GarmentType`, `Fit`; `products.garment_type`, `products.fit` nullable, không điền dữ liệu | — | — |
| AC01 | `src/modules/catalog/product/models/product.model.ts`, `src/modules/catalog/product/data/product-prisma.ts`, `src/modules/catalog/product/data/prisma-product.repository.ts`, `src/modules/catalog/product/data/prisma-product-storefront.repository.ts`, `src/modules/catalog/product/services/contracts/product.repository.ts` | Hằng `GarmentType`, `Fit` + `enumsMatchPrisma`; đọc/ghi hai trường | — | — |
| AC02 | `src/modules/catalog/product/admin/dto/create-product.dto.ts`, `src/modules/catalog/product/admin/dto/update-product.dto.ts` | `garmentType?`, `fit?` (`@IsEnum`, nullable khi sửa) | — | 400 enum sai |
| AC02 | `src/modules/catalog/product/models/product-garment.rules.ts`, `src/modules/catalog/product/services/admin-product.service.ts` | `assertGarmentGender(state)` khi tạo/sửa (giá trị sau gộp) | message tiếng Anh | 400 |
| AC03 | `src/modules/catalog/product/models/product-garment.rules.ts`, `src/modules/catalog/product/services/admin-product.service.ts` | `assertPublishable(state)` khi trạng thái sau thao tác là `ACTIVE`: `update`, `unarchive` (Q4) | message tiếng Anh | 400 |
| AC04 | `src/modules/catalog/product/api/dto/product-response.dto.ts`, `docs/openapi/openapi.json`, `src/modules/catalog/product/testing/product-test-services.ts` | Hai trường nullable trong response chung; sinh lại OpenAPI | — | — |
| AC05 | `prisma/schema/schema.prisma`, `prisma/schema/enums.prisma`, `prisma/migrations/20261217110000_size_chart_values/migration.sql` | Enum `BodyMeasurement`; bảng `size_chart_values` PK (garment_type, gender, size_id, measurement), `value_mm` CHECK > 0 và % 5 = 0, FK `sizes` Restrict | — | — |
| AC05 | `src/modules/catalog/size-chart/models/size-chart.model.ts`, `src/modules/catalog/size-chart/models/size-chart.rules.ts` | Cột theo Loại trang phục (spec mục 4); kiểm Loại trang phục có bảng, Giới tính, đủ cột, dương, bội 0,5 | message tiếng Anh | 400 |
| AC05 | `src/modules/catalog/size-chart/services/contracts/size-chart.repository.ts`, `src/modules/catalog/size-chart/data/prisma-size-chart.repository.ts`, `src/modules/catalog/size-chart/services/size-chart.service.ts` | Đọc ô theo cặp; upsert/xoá một dòng trong transaction; ghép size qua `ProductOptionService` | — | 404 size |
| AC05 | `src/modules/catalog/size-chart/admin/controllers/admin-size-chart.controller.ts`, `src/modules/catalog/size-chart/admin/dto/upsert-size-chart-row.dto.ts`, `src/modules/catalog/size-chart/api/dto/size-chart-response.dto.ts`, `src/modules/catalog/catalog.module.ts`, `src/common/swagger/api-tags.ts`, `scripts/generate-oxlint-boundaries.ts`, `oxlint.json` | GET/PUT/DELETE; quyền product-option (Q5, Q6); param kiểm ở `size-chart.rules.ts` (bỏ params DTO); feature `size-chart` vào `MODULE_FEATURES` | — | 403 Staff |
| AC05 | `test/support/catalog-fixtures.ts` | `size({ isHidden, sortOrder })`, `productRecord(...)`, `cleanup()` xoá `size_chart_values` của size đã tạo (review S5) | — | — |
| AC06 | `src/modules/catalog/size-chart/storefront/controllers/size-chart.controller.ts`, `src/modules/catalog/size-chart/services/size-chart.service.ts` | `GET /products/:id/size-chart` qua `ProductService.findOne`; bỏ size ẩn (Q7) | — | 404, `rows: []` |
| AC07 | `docs/canonical/business/04-business-rules.md`, `docs/canonical/architecture/11-database.md`, `docs/openapi/openapi.json`, `docs/canonical/architecture/01-system.md`, `docs/canonical/architecture/modules/catalog.md`, `src/modules/catalog/README.md` | BR-CAT-23 ghi cột; mô tả cột và bảng mới; cây thư mục và route của feature mới | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| — | config không khai `sharedPaths` | — | — |

## 2. Tests per AC

Test design: `.delivery/79-garment-type-fit-gender-size-charts/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/product/services/admin-product.service-garment.spec.ts`: tạo không có hai trường lưu `null`<br>`test/admin/catalog/products.e2e-spec.ts`: TC-GARMENT-001 Sản phẩm tạo không có hai trường trả `null`, `null` | — | — | — |
| AC02 | `src/modules/catalog/product/models/product-garment.rules.spec.ts`: bảng Giới tính × Loại trang phục<br>`test/admin/catalog/products.e2e-spec.ts`: TC-GARMENT-002 tạo/sửa trả đúng hai trường; TC-GARMENT-003 Unisex hoặc Trẻ em với Loại trang phục 400, không lưu | — | — | — |
| AC03 | `src/modules/catalog/product/models/product-garment.rules.spec.ts`: bảng Phom × Loại trang phục × trạng thái; `src/modules/catalog/product/services/admin-product.service-garment.spec.ts`: unarchive thiếu Phom 400<br>`test/admin/catalog/products.e2e-spec.ts`: TC-GARMENT-004 Nháp thiếu Phom lưu được, `status: ACTIVE` thiếu Phom 400; TC-GARMENT-005 Phom ngoài danh sách 400 | — | — | — |
| AC04 | `src/modules/catalog/product/services/product.service.spec.ts`: chi tiết công khai có `garmentType`, `fit`<br>`test/storefront/catalog/products.e2e-spec.ts`: TC-GARMENT-006 response công khai có `garmentType`, `fit` | — | — | — |
| AC05 | `src/modules/catalog/size-chart/models/size-chart.rules.spec.ts`: dương, bội 0,5, đủ cột, thừa cột, SUIT, KIDS; `src/modules/catalog/size-chart/services/size-chart.service.spec.ts`: size ẩn giữ dòng<br>`test/admin/catalog/size-charts.e2e-spec.ts`: TC-SIZECHART-001 Admin sửa rồi đọc; TC-SIZECHART-002 Staff đọc được, sửa 403; TC-SIZECHART-003 giá trị 96.3 400, không lưu; TC-SIZECHART-004 size ẩn vẫn giữ dòng | — | — | — |
| AC06 | `src/modules/catalog/size-chart/services/size-chart.service.spec.ts`: Sản phẩm không có Loại trang phục 404<br>`test/storefront/catalog/size-chart.e2e-spec.ts`: TC-SIZECHART-005 Người mua đọc bảng của Sản phẩm; TC-SIZECHART-005 bảng chưa có dòng 200 `rows: []`; TC-SIZECHART-006 Sản phẩm không có Loại trang phục, Bộ vest, DRAFT, ARCHIVED 404 | — | — | — |
| AC07 | bước gate `lint`, `typecheck`, `tests`, `script:swagger` và `prisma migrate diff`: TC-GARMENT-007 repo đạt, schema không lệch | — | — | — |

Test supertest trong `test/` (`commands.e2e`) là layer integration (`component`): capability `e2e` (Playwright) tắt nên cột E2E để trống.

## 3. Test data (capability `real-api`)

Tắt.

## 4. Shared-environment writes (approved at G1)

Không có. E2E trên `be_demo_test` local.

## 5. External requests

Không có.

## 6. Test → evidence map

`.delivery/79-garment-type-fit-gender-size-charts/evidence-map.json`: tên test e2e chứa TC id → AC; AC07 qua các bước gate.
