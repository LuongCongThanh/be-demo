# 51-order-stock-movements-and-inventory-history: Movement khi trừ kho cho đơn, danh sách Tồn kho và lịch sử biến động — Spec

|  |  |
| --- | --- |
| Ticket | [51](../../../docs/supporting/plan/tasks/done/51-order-stock-movements-and-inventory-history.md) (gộp 65, phần inventory của 73) |
| Linked docs | 11-database §4.5; modules/inventory.md; US-701/702/703; BR-INV-02/09/10/11; 02-actors §3.2; ADR 0015, 0023, 0026 / — |
| API contract | `docs/openapi/openapi.json` (repo tự sinh) |
| External status | — |

## 1. What the ticket does

(51) Đặt đơn COD ghi movement `SALE` mỗi Biến thể, gắn `orderId`. (65) Back-office có danh sách Tồn kho và sổ biến động; lý do điều chỉnh cố định; Quyền Tồn kho riêng, Staff được dùng. (73) Tham số không phải UUID trả 400. Dữ liệu `catalog`, `user-profile` vào qua Port (Q1).

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Đặt hàng thành công tạo đúng một movement mỗi variant; thất bại vì thiếu hàng không tạo movement nào | local | — | `commitStockForOrder` ghi movement `SALE` (delta âm, before/after, `order_id`) qua `InventoryRepository` | inventory, schema | — |
| AC02 | Response checkout không đổi; Swagger diff rỗng (phần checkout) | local | — | Không sửa `checkout`; so `openapi.json` phần checkout | checkout | — |
| AC03 | Quyết định bước 1 được người dùng chọn và ghi lại trước khi code | local | — | ADR mới (Port `VariantDirectory`, `ActorDirectory`), sửa 01-system §8 | docs/adr | — |
| AC04 | Adjust: lý do ngoài danh sách 400; `OTHER` thiếu `note` 400; Staff adjust được | local | — | `AdjustInventoryDto.reason` enum, `note`; type `RECEIPT`/`ADJUSTMENT` | `POST …/adjust` | — |
| AC05 | `GET /admin/inventory/:variantId`: `onShelfQuantity` → `stockQuantity`, khai Response DTO (gồm `maximumDecrease`) | local | — | Response DTO dùng chung cho get và adjust | `GET …/:variantId` | — |
| AC06 | `GET /admin/inventory`: `q` (SKU/tên, không phân biệt hoa thường, dấu), `availableBelow`, phân trang trong DB, sắp `sku`, `id`; Hàng chờ xuất từ đơn COD | local | — | Port `VariantDirectory` (catalog SQL), mức tồn từ `inventory` | `GET /admin/inventory` | — |
| AC07 | `GET /admin/inventory/movements`: lọc `variantId`, `from`, `to` (không tính), `type`; có movement adjust, Kiểm kê, đơn COD; `actorName` | local | — | Route khai trước `:variantId`; `sku` qua `VariantDirectory`, tên qua `ActorDirectory` | `GET …/movements` | — |
| AC08 | Quyền `OPERATIONS_INVENTORY_VIEW`/`_MANAGE` thay `CATALOG_PRODUCT_*` trên mọi endpoint Tồn kho; thêm vào `STAFF_PERMISSIONS`; 401; 403 Khách hàng | local | — | Enum, `role-permissions.ts` + spec, controller | security | — |
| AC09 | Unit test service (lọc ngưỡng, tìm, Số lượng bán được) với fake Port | local | — | `*.service.spec.ts` dùng fake `InventoryRepository`, `VariantDirectory` | services | — |
| AC10 | Contract: `openapi.json` khớp `openapi:write`; `e2e:contract-report` không còn hai operation mới; không Breaking Change ngoài enum lý do và Quyền | local | — | `@ApiTags(API_TAGS.INVENTORY.name)`, Response DTO, `@ApiErrorResponses` | openapi | — |
| AC11 | Docs: `modules/inventory.md`, dòng BR-INV-09, US-702 trong `traceability.md`; report ghi lựa chọn `reason`, quyết định bước 1, Breaking Change | local | — | Sửa docs, report | docs | — |
| AC12 | `variantId`/`countId` không phải UUID ở 4 route cũ và query `variantId` của `/movements` không trả 500 | local | — | `ParseUUIDPipe`, `@IsUUID`; bỏ `it.skip`, kỳ vọng 400 | controller | — |

To code: AC01–AC12. External: —. Cổng chung (build, typecheck, lint, `lint:boundaries:check`, test, test:e2e, format:check) chạy ở verify.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /api/v1/admin/inventory` | New | Query `page`, `limit`, `q`, `availableBelow` (int ≥ 0); `{ data, meta }`, dòng: `variantId`, `sku`, `productId`, `productName`, `size`/`color` (`id`, `code`, `name`), `status`, `stockQuantity`, `reservedQuantity`, `awaitingDispatchQuantity`, `availableQuantity` | AC06 |
| `GET /api/v1/admin/inventory/movements` | New | Query `page`, `limit`, `variantId` (UUID), `from`, `to`, `type`; dòng: `id`, `createdAt`, `variantId`, `sku`, `type`, `quantityDelta`, `beforeQuantity`, `afterQuantity`, `reason`, `note`, `orderId`, `actorUserId`, `actorName` | AC07 |
| `GET /admin/inventory/:variantId` | Changed | `onShelfQuantity` → `stockQuantity`; schema 200 khai; Quyền VIEW; non-UUID 400 | AC05, AC08, AC12 |
| `POST …/:variantId/adjust` | Changed (breaking) | `reason` enum `RECEIPT`/`DAMAGED`/`SAMPLE`/`COUNT_CORRECTION`/`OTHER`, `note?` (bắt buộc với `OTHER`); response như get; Quyền MANAGE | AC04, AC05, AC08 |
| `POST …/:variantId/counts`, `POST …/counts/:countId/confirm` | Changed | Quyền MANAGE; non-UUID 400 | AC08, AC12 |
| `POST /checkout/orders/COD` | Unchanged | — | AC02 |

New errors to handle: 400 non-UUID, 400 lý do/note; 403 cho Staff không còn ở các route ghi.

## 4. Screens / modules

- `inventory`: Port `VariantDirectory`, `ActorDirectory`; `inventory_movements` thêm `type`, `order_id`, `note`; `actor_user_id`, `reason` nullable.
- `catalog`, `user-profile` (export `UserProfileService` lần đầu): adapter của hai Port, ghép ở `src/composition/`. `checkout`: không sửa.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC03 | Ghép dữ liệu catalog/user-profile ở đâu | (a) catalog phục vụ; (b) CMS ghép; (c) Port của inventory | (c) | (c) Port `VariantDirectory`, `ActorDirectory` của inventory, ghép ở `src/composition/` | user, 2026-12-21 | ADR mới |
| Q2 | AC01 | Actor của movement `SALE` | null; userId Khách hàng | null | null; `actor_user_id` nullable theo 11-database §4.5 | user, 2026-12-21 | no |
| Q3 | AC12 | Non-UUID trả mã nào | 400 `ParseUUIDPipe`; 404 | 400 | 400 qua `ParseUUIDPipe` / `@IsUUID` | user, 2026-12-21 | no |
| Q4 | AC04 | Dòng movement cũ (reason tự do) | backfill; giữ text | backfill | Backfill: kiểm kê → `STOCK_COUNT`/`COUNT_CORRECTION`; còn lại `ADJUSTMENT`/`OTHER`, note = reason cũ | user, 2026-12-21 | no |
| Q5 | AC01 | `reason` của movement `SALE` | null + `order_id`; chuỗi có mã đơn | null, `type SALE`, `order_id` | theo khuyến nghị | user G1, 2026-12-21 | no |
| Q6 | AC07 | Giá trị enum `type` | 7 giá trị đích; chỉ 4 đang dùng | 7 giá trị của 11-database §4.5, viết hoa | theo khuyến nghị | user G1, 2026-12-21 | no |
| Q7 | AC07 | "Mã đơn khi có" trả gì | `orderId`; `orderNumber` | `orderId`: inventory không đọc `orders` (01-system §7) | theo khuyến nghị | user G1, 2026-12-21 | no |
| Q8 | AC04 | `type` của adjust và Kiểm kê | theo lý do | `RECEIPT` → `RECEIPT`; lý do khác → `ADJUSTMENT`; confirm → `STOCK_COUNT`, `COUNT_CORRECTION`, note mã phiếu | theo khuyến nghị | user G1, 2026-12-21 | no |
| Q9 | AC06 | "Dưới ngưỡng" | `<`; `<=` | `availableQuantity < availableBelow` | theo khuyến nghị | user G1, 2026-12-21 | no |
| Q10 | AC06 | Biến thể nào vào danh sách | mọi trạng thái; chỉ ACTIVE | mọi trạng thái, trả `status` | theo khuyến nghị | user G1, 2026-12-21 | no |
| Q11 | AC04 | Độ dài `note` | — | 1–500 ký tự như cột `reason` hiện có | theo khuyến nghị | user G1, 2026-12-21 | no |
| Q12 | AC01 | FK `order_id` khi test xoá đơn | RESTRICT + sửa cleanup 4 e2e; SET NULL | RESTRICT: sổ chỉ thêm, không mất liên kết đơn; cleanup xoá movement trước | theo khuyến nghị | user G1, 2026-12-21 | no |

New glossary terms: none (Tồn kho, Giữ hàng, Hàng chờ xuất, Số lượng bán được, Điều chỉnh tồn kho đã có).

## 6. Plan (lite mode only)

Mode: full; xem plan.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
