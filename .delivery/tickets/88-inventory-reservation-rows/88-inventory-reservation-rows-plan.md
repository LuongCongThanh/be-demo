# 88-inventory-reservation-rows: Plan

Spec: [88-inventory-reservation-rows-spec.md](88-inventory-reservation-rows-spec.md) (decisions and questions: spec section 5). Mode: full.

Mẫu: adapter tính tổng Giữ hàng `active` còn hạn bằng SQL (`expires_at > clock_timestamp()`); đổi trạng thái bằng một `UPDATE` có điều kiện `status = 'active'`, như `stock-count-confirm-race`. S1 đổi một lần vì migration bỏ cột.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC06, AC07, AC08 | migration, `schema.prisma`, `enums.prisma`, `inventory` model/repository/services, `checkout` model/calculator/mapper, seed, fixture, `PrismaService` (Q10) | `inventory.service.spec.ts`, `admin-inventory.service.spec.ts`, `inventory-overview.service.spec.ts`, `checkout.spec.ts` | TC-RSV-001..006 | — |
| S2 | AC03, AC04, AC05, AC09 | `inventory.service.ts`, repository, canonical docs | `inventory.service.spec.ts` | TC-RSV-007..012 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | prisma/schema/schema.prisma, prisma/schema/enums.prisma, prisma/migrations/20261222160000_inventory_reservations/migration.sql | bảng `inventory_reservations`, enum `InventoryReservationStatus`, partial UK, IX, CHECK (SQL tay), FK RESTRICT (Q7); bỏ `reserved_quantity`, `before_reserved`, `after_reserved` | — | — |
| AC02 | src/modules/inventory/models/inventory.model.ts, src/modules/inventory/models/inventory-overview.model.ts, src/modules/inventory/services/contracts/inventory.repository.ts, src/modules/inventory/data/prisma-inventory.repository.ts, src/modules/inventory/services/inventory.service.ts, src/modules/inventory/services/inventory-overview.service.ts, src/infrastructure/database/prisma.service.ts | tổng Giữ hàng active còn hạn; `available = max(0, quantity − reserved)`; `decrementIfSufficient` bỏ tham số bộ đếm; `availableBelow` dùng tổng mới (Q1); phiên DB `TimeZone=UTC` (Q10) | — | không có Giữ hàng → reserved 0 |
| AC06 | src/modules/inventory/services/admin-inventory.service.ts, src/modules/inventory/admin/dto/inventory.dto.ts, src/modules/inventory/admin/dto/inventory-list.dto.ts | `reservedQuantity` của detail, adjust, list tính từ bản ghi; mô tả trường | — | — |
| AC07 | src/modules/checkout/models/checkout.model.ts, src/modules/checkout/services/checkout-calculator.service.ts, src/modules/checkout/storefront/mappers/checkout-response.mapper.ts, test/storefront/checkout/checkout.e2e-spec.ts | bỏ `CheckoutLine.reservedQuantity` và `VariantAvailability.reservedQuantity` (Q2); fingerprint, COD không đổi | — | — |
| AC08 | prisma/seed.ts, src/modules/catalog/product/testing/product-test-services.ts, src/modules/catalog/product/services/admin-product.service-lifecycle.spec.ts, src/modules/catalog/product/services/admin-product.service-offering.spec.ts, src/modules/catalog/product/services/product.service.spec.ts, src/modules/catalog/product/services/storefront-product-list.service.spec.ts, test/admin/catalog/products.e2e-spec.ts, test/admin/inventory/inventory.e2e-spec.ts, test/admin/inventory/inventory-list.e2e-spec.ts, test/storefront/cart/cart.e2e-spec.ts, test/system/stock-count-confirm-race.e2e-spec.ts, test/support/cod-order-fixtures.ts, test/support/reservation-fixtures.ts | bỏ bộ đếm khỏi seed, fixture, spec; `reservation-fixtures.ts` tạo đơn thật (FK), dọn trước khi xoá đơn | — | — |
| AC03 | src/modules/inventory/models/inventory-reservation.model.ts, test/system/inventory-reservation.e2e-spec.ts, test/system/inventory-reservation-race.e2e-spec.ts | `reserve(orderId, lines, expiresAt)`: `SELECT … FOR UPDATE` theo `variant_id` tăng dần; thiếu → `ConflictError` kèm `{ variantId, available }` (Q5) | — | rollback không để Giữ hàng mồ côi |
| AC04 | src/modules/inventory/services/inventory.service.ts | `convertReservations(orderId)` → `{ converted }` (Q8); thắng thì trừ kho, movement `SALE`, Hàng chờ xuất như `commitStockForOrder` | — | thua → không trừ kho |
| AC05 | src/modules/inventory/data/prisma-inventory.repository.ts | `releaseReservations(orderId, 'released' \| 'expired')` có điều kiện; ghi `resolved_at` | — | không còn dòng active → 0 dòng |
| AC09 | docs/canonical/adr/0003-inventory-reservations-and-transactional-outbox.md, docs/canonical/architecture/04-data-flows.md, docs/canonical/architecture/modules/inventory.md, docs/canonical/architecture/11-database.md, docs/canonical/architecture/modules/ordering.md, docs/openapi/openapi.json | trạng thái triển khai, bỏ câu bộ đếm O(1), tên hàm (Q4), §4.5/§7 và `ordering.md` (Q3); OpenAPI sinh lại không diff | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| src/modules/inventory/services/inventory.service.ts | module `inventory` sở hữu Tồn kho; cart, catalog, checkout đọc `getAvailability` | `available` giữ nghĩa và kiểu; chỉ bỏ trường `reservedQuantity` không ai đọc | cart, catalog (ready-to-wear, storefront list, suit), checkout |
| src/infrastructure/database/prisma.service.ts | hạn lệch khi DB TimeZone ≠ UTC (Q10) | chỉ thêm `options`; DB UTC (CI) không đổi | mọi module dùng `PrismaService` |
| test/support/cod-order-fixtures.ts | FK RESTRICT chặn xoá đơn có Giữ hàng | thêm `deleteMany`, không đổi hành vi | e2e checkout, order, inventory |

## 2. Tests per AC

Test design: `.delivery/88-inventory-reservation-rows/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | inventory-reservation.e2e-spec.ts: TC-RSV-001 partial UK chặn hai dòng active cùng `(order, variant)`, cho phép khi dòng cũ `released`; TC-RSV-002 CHECK `quantity > 0` | — | — | — |
| AC02 | inventory.service.spec.ts: bảng quantity/reserved → available (0, bằng, lớn hơn → 0, không Giữ hàng)<br>inventory-reservation.e2e-spec.ts: TC-RSV-003 Giữ hàng `expiresAt` quá khứ không trừ, tương lai trừ | — | — | — |
| AC06 | admin-inventory.service.spec.ts: detail/adjust trả `reservedQuantity` từ repository; inventory-overview.service.spec.ts: list và `availableBelow`<br>inventory.e2e-spec.ts: TC-RSV-004 detail trả đúng tổng Giữ hàng active còn hạn<br>inventory-list.e2e-spec.ts: TC-RSV-005 list và `availableBelow` tính từ bản ghi | — | — | — |
| AC07 | checkout.spec.ts: fingerprint Tính thử như trước, dòng không còn `reservedQuantity`<br>checkout.e2e-spec.ts: TC-RSV-006 đặt đơn COD như cũ, response không đổi | — | — | — |
| AC08 | product.service.spec.ts: availability không còn `reservedQuantity`<br>stock-count-confirm-race.e2e-spec.ts: TC-RSV-013 Kiểm kê không đọc bộ đếm | — | — | — |
| AC03 | inventory.service.spec.ts: `reserve` đủ hàng tạo dòng; thiếu hàng ném `ConflictError` kèm `variantId` và `available`; khoá theo `variantId` tăng dần<br>inventory-reservation.e2e-spec.ts: TC-RSV-007 một dòng thiếu thì rollback, không để Giữ hàng<br>inventory-reservation-race.e2e-spec.ts: TC-RSV-008 hai `reserve` món cuối: đúng một thành công, available ≥ 0 | — | — | — |
| AC04 | inventory.service.spec.ts: `convertReservations` thắng trừ kho và ghi Hàng chờ xuất; số dòng lệch → `{ converted: false }`, không trừ<br>inventory-reservation.e2e-spec.ts: TC-RSV-009 convert sau hết hạn → thua; TC-RSV-010 convert ghi movement `SALE` | — | — | — |
| AC05 | inventory.service.spec.ts: `releaseReservations` chỉ đổi dòng active<br>inventory-reservation-race.e2e-spec.ts: TC-RSV-011 convert và release cùng đơn: đúng một bên đổi được; TC-RSV-012 release `expired` ghi `resolved_at` | — | — | — |
| AC09 | — (tài liệu: `step:script:conventions`, `step:script:swagger`, review) | — | — | — |

## 6. Test → evidence map

`.delivery/88-inventory-reservation-rows/evidence-map.json` (khoá = tiêu đề test): TC-RSV-001, 002 → AC01; 003 → AC02; 007, 008 → AC03; 009, 010 → AC04; 011, 012 → AC05; 004, 005 → AC06; 006 → AC07; 013 → AC08; `step:script:*` → AC09.

## 7. Review

R1: tên test mang mã luật (S1); `inventory_reservations` thêm `created_at`/`updated_at` (S3); trạng thái Giữ hàng một nguồn (S6). Còn lại report-only.
