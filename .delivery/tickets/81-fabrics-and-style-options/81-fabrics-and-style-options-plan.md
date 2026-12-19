# 81-fabrics-and-style-options: Plan

Spec: [81-fabrics-and-style-options-spec.md](81-fabrics-and-style-options-spec.md) (decisions and questions: spec section 5). Mode: full. Q15: một bảng `style_options`.


## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC07 | schema, feature `fabric`, `style-option` | `fabric.rules.spec.ts`, `fabric.service.spec.ts`, `style-option.service.spec.ts` | TC-FAB-001..005 | — |
| S2 | AC04, AC05, AC06 | `product-offering.rules.ts`, danh sách Vải | `product-offering.rules.spec.ts`, `admin-product-fabric.service.spec.ts`, `fabric.service.spec.ts` | TC-FAB-006..008 | S1 |
| S3 | AC08, AC09, AC10 | chi tiết công khai, OpenAPI | `product.service.spec.ts` | TC-FAB-009..011 | S1, S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `prisma/schema/schema.prisma`, `prisma/schema/enums.prisma`, `prisma/migrations/20261219100000_fabrics_and_style_options/migration.sql`, `src/modules/catalog/fabric/models/fabric.model.ts`, `src/modules/catalog/fabric/models/fabric.rules.ts`, `src/modules/catalog/fabric/services/contracts/fabric.repository.ts`, `src/modules/catalog/fabric/data/prisma-fabric.repository.ts`, `src/modules/catalog/fabric/services/fabric.service.ts`, `src/modules/catalog/fabric/services/fabric-image.service.ts`, `src/modules/catalog/fabric/admin/controllers/admin-fabric.controller.ts`, `src/modules/catalog/fabric/admin/controllers/admin-fabric-image.controller.ts`, `src/modules/catalog/fabric/admin/dto/create-fabric.dto.ts`, `src/modules/catalog/fabric/admin/dto/update-fabric.dto.ts`, `src/modules/catalog/fabric/admin/dto/fabric-image.dto.ts`, `src/modules/catalog/fabric/storefront/dto/list-fabrics-query.dto.ts`, `src/modules/catalog/fabric/api/dto/fabric-response.dto.ts`, `src/modules/catalog/fabric/api/mappers/fabric.mapper.ts`, `src/modules/catalog/catalog.module.ts` | bảng `fabrics` (Q1–Q3, Q10, Q11) | — | 400, 404, 409 |
| AC02 | migration, schema, `src/modules/catalog/style-option/models/style-option.model.ts`, `src/modules/catalog/style-option/services/contracts/style-option.repository.ts`, `src/modules/catalog/style-option/data/prisma-style-option.repository.ts`, `src/modules/catalog/style-option/services/style-option.service.ts`, `src/modules/catalog/style-option/services/style-option-image.service.ts`, `src/modules/catalog/style-option/admin/controllers/admin-style-option.controller.ts`, `src/modules/catalog/style-option/admin/dto/style-option-image.dto.ts`, `src/modules/catalog/style-option/admin/dto/create-style-option.dto.ts`, `src/modules/catalog/style-option/admin/dto/update-style-option.dto.ts`, `src/modules/catalog/style-option/api/dto/style-option-response.dto.ts`, `src/modules/catalog/style-option/api/mappers/style-option.mapper.ts` | bảng `style_options(kind)`; ảnh như Danh mục; `src/common/swagger/api-tags.ts` | — | 400, 404 |
| AC03 | `src/modules/catalog/fabric/services/fabric.service.ts`, `src/modules/catalog/fabric/data/prisma-fabric.repository.ts`, `src/modules/catalog/style-option/services/style-option.service.ts`, `scripts/generate-oxlint-boundaries.ts`, `oxlint.json` | `isHidden`; DELETE Vải đã dùng → 409 (Q4, Q6); hai feature vào `MODULE_FEATURES` | — | 409 |
| AC07 | `src/modules/catalog/fabric/storefront/controllers/fabric.controller.ts`, `src/modules/catalog/fabric/storefront/dto/list-fabrics-query.dto.ts` | `GET /fabrics` (Q12) | — | `[]` |
| AC04 | migration (`product_fabrics`), `src/modules/catalog/product/admin/controllers/admin-product-fabric.controller.ts`, `src/modules/catalog/product/admin/dto/set-product-fabrics.dto.ts`, `src/modules/catalog/product/services/admin-product-fabric.service.ts`, `src/modules/catalog/product/services/contracts/product-fabric.repository.ts`, `src/modules/catalog/product/data/prisma-product-fabric.repository.ts`, `src/modules/catalog/product/services/product.service.ts`, `src/modules/catalog/product/services/contracts/product.repository.ts`, `src/modules/catalog/product/data/prisma-product.repository.ts`, `src/modules/catalog/product/admin/dto/product-detail-response.dto.ts`, `src/modules/catalog/product/api/mappers/product-offering.mapper.ts`, `src/modules/catalog/product/api/dto/product-offering-response.dto.ts` | PUT (Q7–Q9) dưới khoá Sản phẩm; Admin + `bespoke.fabricIds` | — | 400, 404 |
| AC05 | `src/modules/catalog/product/models/product-offering.rules.ts`, `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts`, `src/modules/catalog/product/services/admin-product-image.service.ts`, `src/modules/catalog/fabric/data/prisma-fabric.repository.ts`, `src/modules/catalog/product/testing/product-test-services.ts`, `src/modules/catalog/product/services/admin-product.service-offering.spec.ts`, `src/modules/catalog/product/services/admin-product.service-lifecycle.spec.ts` | `PublishState.visibleFabrics`; ẩn Vải kiểm Sản phẩm `ACTIVE` dùng nó bằng `isPublishable` | — | 400 |
| AC06 | `test/support/catalog-fixtures.ts` | fixture `fabric()`, Sản phẩm chỉ May đo đăng bán được | — | — |
| AC08 | `src/modules/catalog/product/services/product.service.ts`, `src/modules/catalog/product/data/prisma-product-storefront.repository.ts`, `src/modules/catalog/product/services/contracts/product-storefront.repository.ts`, `src/modules/catalog/product/api/dto/bespoke-options-response.dto.ts`, `src/modules/catalog/product/models/bespoke-options.ts`, `src/modules/catalog/product/storefront/dto/storefront-product-detail-response.dto.ts` | `bespoke.options` (Q13, Q14) | — | `[]` |
| AC09 | `docs/openapi/openapi.json`, `docs/canonical/architecture/01-system.md`, `docs/canonical/architecture/11-database.md`, `docs/canonical/architecture/modules/catalog.md`, `src/modules/catalog/README.md` | `openapi:write`, docs | — | — |
| AC10 | — | cổng verify | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `test/support/catalog-fixtures.ts` | May đo cần Vải | thêm `fabric()` | e2e catalog |
| `scripts/generate-oxlint-boundaries.ts` | feature mới | chỉ thêm hai tên | `lint`, `test:scripts` |
| `.prettierignore` | bỏ build Cargo | 1 dòng | `format:check` |

## 2. Tests per AC

Test design: `test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/fabric/models/fabric.rules.spec.ts`: biên Super, g/m<br>`test/admin/catalog/fabrics.e2e-spec.ts`: TC-FAB-001 CRUD, màu, mã, ảnh | — | — | — |
| AC02 | `src/modules/catalog/style-option/services/style-option.service.spec.ts`: tách theo `kind`<br>`test/admin/catalog/style-options.e2e-spec.ts`: TC-FAB-002 CRUD, ảnh | — | — | — |
| AC03 | `src/modules/catalog/fabric/services/fabric.service.spec.ts`: xoá Vải đã dùng → 409<br>`test/admin/catalog/fabrics.e2e-spec.ts`: TC-FAB-003 ẩn, xoá; TC-FAB-004 quyền | — | — | — |
| AC07 | `test/storefront/catalog/fabrics.e2e-spec.ts`: TC-FAB-005 bộ lọc | — | — | — |
| AC04 | `src/modules/catalog/product/services/admin-product-fabric.service.spec.ts`: Vải ẩn mới → 400<br>`test/admin/catalog/product-fabrics.e2e-spec.ts`: TC-FAB-006 PUT, `fabricIds` | — | — | — |
| AC05 | `src/modules/catalog/product/models/product-offering.rules.spec.ts`: bảng quyết định<br>`test/admin/catalog/product-fabrics.e2e-spec.ts`: TC-FAB-007 ẩn/gỡ Vải hiện cuối → 400 | — | — | — |
| AC06 | `test/admin/catalog/product-fabrics.e2e-spec.ts`: TC-FAB-008 Nháp, đăng bán | — | — | — |
| AC08 | `src/modules/catalog/product/services/product.service.spec.ts`: TC-FAB-009<br>`test/storefront/catalog/products.e2e-spec.ts`: TC-FAB-009 | — | — | — |
| AC09 | gate `script:swagger`: TC-FAB-010 | — | — | — |
| AC10 | gate `lint`, `typecheck`, `tests`, `e2e`, `script:migrate-drift`: TC-FAB-011 | — | — | — |

## 3. Test data (capability `real-api`)

—

## 4. Shared-environment writes (approved at G1)

—

## 5. External requests

—

## 6. Test → evidence map

`evidence-map.json`.
