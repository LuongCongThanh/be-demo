# 51-order-stock-movements-and-inventory-history: Plan

Spec: [51-order-stock-movements-and-inventory-history-spec.md](51-order-stock-movements-and-inventory-history-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC03, AC04, AC05, AC08, AC12 | schema, migration, inventory model/service/repo/dto/controller, Quyền, ADR | `inventory.service.spec.ts`, `admin-inventory.service.spec.ts`, `inventory.dto.spec.ts`, `role-permissions.spec.ts` | TC-INV-001..006 | — |
| S2 | AC06, AC07, AC09 | Port, composition, list/movements | `inventory-overview.service.spec.ts`, `variant-directory.query.spec.ts` | TC-INV-007..011 | S1 |
| S3 | AC02, AC10, AC11 | `openapi.json`, docs, traceability | gate | — | S1, S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `prisma/schema/schema.prisma`, `prisma/schema/enums.prisma`, `prisma/migrations/<ts>_inventory_movement_type_and_order/migration.sql`, `src/modules/inventory/models/inventory.model.ts`, `src/modules/inventory/services/inventory.service.ts`, `src/modules/inventory/services/contracts/inventory.repository.ts`, `src/modules/inventory/data/prisma-inventory.repository.ts` | Enum type (Q6), lý do; cột `type`, `order_id`, `note`; actor, reason nullable; backfill Q4. `commitStockForOrder` ghi `SALE` mỗi dòng | — | thiếu hàng: rollback, 409 như cũ |
| AC03 | `docs/canonical/adr/0035-inventory-reads-catalog-and-profile-through-ports.md`, `docs/canonical/architecture/01-system.md` | ADR Q1 trước code; §8 ghi chiều Port | — | — |
| AC04 | `src/modules/inventory/admin/dto/inventory.dto.ts`, `src/modules/inventory/services/admin-inventory.service.ts` | `reason` `@IsEnum`, `note` `@ValidateIf(OTHER)` 1–500; type theo Q8; confirm → `STOCK_COUNT` | — | 400 |
| AC05 | `src/modules/inventory/admin/dto/inventory.dto.ts`, `src/modules/inventory/services/admin-inventory.service.ts` | `InventoryLevelResponseDto` (`stockQuantity`, `reservedQuantity`, `availableQuantity`, `maximumDecrease`) | — | 404 không có dòng tồn |
| AC06 | `src/modules/inventory/services/contracts/variant-directory.port.ts`, `src/modules/inventory/services/inventory-overview.service.ts`, `src/modules/inventory/admin/controllers/inventory.controller.ts`, `src/modules/inventory/admin/dto/inventory-list.dto.ts`, `src/modules/catalog/services/catalog.service.ts`, `src/modules/catalog/services/contracts/variant-card.repository.ts`, `src/modules/catalog/data/prisma-variant-card.repository.ts`, `src/modules/catalog/data/variant-directory.query.ts`, `src/modules/catalog/models/variant-card.model.ts`, `src/modules/catalog/catalog.module.ts`, `src/modules/inventory/models/inventory-overview.model.ts`, `src/modules/inventory/inventory.module.ts`, `src/composition/inventory-directories.module.ts`, `src/app.module.ts` | id dưới ngưỡng → `VariantDirectory.search` → mức tồn của trang | — | rỗng: `data: []` |
| AC07 | `src/modules/inventory/services/contracts/actor-directory.port.ts`, `src/modules/inventory/services/inventory-overview.service.ts`, `src/modules/inventory/admin/dto/inventory-movements.dto.ts`, `src/modules/inventory/data/prisma-inventory.repository.ts`, `src/modules/user-profile/services/user-profile.service.ts`, `src/modules/user-profile/services/contracts/account-name.repository.ts`, `src/modules/user-profile/data/prisma-account-name.repository.ts`, `src/modules/user-profile/user-profile.module.ts` | Lọc, phân trang trong DB; `sku` qua `VariantDirectory.describe`, tên qua `ActorDirectory.fullNamesOf` | — | actor null → `actorName` null |
| AC08 | `src/security/contracts/permission.enum.ts`, `src/security/contracts/role-permissions.ts`, `src/modules/inventory/admin/controllers/inventory.controller.ts`, `src/common/swagger/api-tags.ts` | `OPERATIONS_INVENTORY_VIEW`/`_MANAGE`; Staff có cả hai; tag `Inventory` | — | 401, 403 |
| AC09 | `src/modules/inventory/services/inventory-overview.service.spec.ts` | Fake Port | — | — |
| AC10 | `docs/openapi/openapi.json` | `openapi:write` | — | — |
| AC11 | `docs/canonical/architecture/modules/inventory.md`, `docs/canonical/testing/traceability.md` | §3.1, §4, §5.1, §9; dòng BR-INV-09, US-702 | — | — |
| AC12 | `src/modules/inventory/admin/controllers/inventory.controller.ts`, `src/modules/inventory/admin/dto/inventory-movements.dto.ts` | `ParseUUIDPipe`; `@IsUUID` | — | 400 |
| AC02 | — | Không sửa `src/modules/checkout/` | — | — |

Test plumbing (Q12): cleanup xoá movement trước đơn ở `test/storefront/checkout/checkout.e2e-spec.ts`, `test/system/checkout-race.e2e-spec.ts`, `test/storefront/catalog/suits.e2e-spec.ts`, `inventory.e2e-spec.ts`.

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `permission.enum.ts`, `role-permissions.ts` | enum chung | Quyền cũ giữ | guard |
| `api-tags.ts` | tag chung | thêm một mục | Swagger |
| `catalog.service.ts` | adapter Port | hàm cũ giữ | cart, checkout |
| `user-profile.module.ts` | export lần đầu | — | composition |
| `src/app.module.ts` | import composition | — | app |
| `delivery.config.json`, `scripts/check-migrate-drift.sh` | gate qua cmd.exe | lệnh giữ | dt |

## 2. Tests per AC

Test design: `.delivery/51-order-stock-movements-and-inventory-history/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/inventory/services/inventory.service.spec.ts`: một `SALE` mỗi dòng, delta âm, before/after, `orderId`, actor null<br>`test/admin/inventory/inventory.e2e-spec.ts`: TC-INV-001 đơn COD 2 Biến thể → 2 movement; TC-INV-002 thiếu hàng 409, không movement | — | — | — |
| AC03 | gate `script:conventions` (ADR có trước code) | — | — | — |
| AC04 | `src/modules/inventory/admin/dto/inventory.dto.spec.ts`: bảng lý do × note<br>`src/modules/inventory/services/admin-inventory.service.spec.ts`: type theo Q8<br>`test/admin/inventory/inventory.e2e-spec.ts`: TC-INV-003 lý do lạ 400, `OTHER` thiếu note 400; TC-INV-004 Staff adjust 201 | — | — | — |
| AC05 | `src/modules/inventory/services/admin-inventory.service.spec.ts`: `stockQuantity`, `maximumDecrease`<br>`test/admin/inventory/inventory.e2e-spec.ts`: TC-INV-005 body có `stockQuantity`, không còn `onShelfQuantity` | — | — | — |
| AC06 | `src/modules/inventory/services/inventory-overview.service.spec.ts`: ngưỡng `<`, Số lượng bán được, Hàng chờ xuất<br>`src/modules/catalog/data/variant-directory.query.spec.ts`: `q` SKU/tên `unaccent`, giới hạn id, sắp<br>`test/admin/inventory/inventory-list.e2e-spec.ts`: TC-INV-007 `q` có/không dấu, SKU; TC-INV-008 `availableBelow`, Giữ hàng, Hàng chờ xuất; TC-INV-009 phân trang | — | — | — |
| AC07 | `src/modules/inventory/services/inventory-overview.service.spec.ts`: ghép `sku`, `actorName`<br>`test/admin/inventory/inventory-list.e2e-spec.ts`: TC-INV-010 sổ có adjust, Kiểm kê, đơn COD; lọc `variantId`, `from`/`to`, `type` | — | — | — |
| AC08 | `src/security/contracts/role-permissions.spec.ts`: Staff có 2 Quyền<br>`test/admin/inventory/inventory-list.e2e-spec.ts`: TC-INV-011 401; 403 Khách hàng; 400 `limit` 101, `availableBelow` âm, `from` sai | — | — | — |
| AC09 | `src/modules/inventory/services/inventory-overview.service.spec.ts`: fake `InventoryRepository`, `VariantDirectory`, `ActorDirectory` | — | — | — |
| AC10 | gate `script:swagger`, `script:e2e-contract-report` | — | — | — |
| AC11 | gate `script:conventions` | — | — | — |
| AC12 | `test/admin/inventory/inventory.e2e-spec.ts`: TC-INV-006 4 route + `/movements?variantId=x` → 400 | — | — | — |
| AC02 | `test/storefront/checkout/checkout.e2e-spec.ts`: e2e hiện có vẫn đạt; gate `script:swagger` | — | — | — |

## 3. Test data (capability `real-api`)

—

## 4. Shared-environment writes (approved at G1)

Không có.

## 5. External requests

Không có.

## 6. Test → evidence map

`.delivery/51-order-stock-movements-and-inventory-history/evidence-map.json`: TC-INV-001..011 → AC; AC02, AC03, AC10, AC11 → gate step.
