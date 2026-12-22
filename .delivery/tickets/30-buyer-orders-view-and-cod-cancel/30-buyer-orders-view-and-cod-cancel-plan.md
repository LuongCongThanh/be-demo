# 30-buyer-orders-view-and-cod-cancel: Plan

Spec: [30-buyer-orders-view-and-cod-cancel-spec.md](30-buyer-orders-view-and-cod-cancel-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03 | `BuyerOrderRepository` (port riêng: đọc + huỷ của Khách hàng, tách khỏi `OrderRepository` đặt đơn), `buyer-orders.service.ts`, controller, DTO, mapper | `buyer-orders.service.spec.ts` | TC-ORD-001..003 | — |
| S2 | AC04, AC05, AC06, AC07 | schema + migration, bảng chuyển, cancel, inventory, voucher, docs, `openapi.json` | `order-transitions.spec.ts`, `buyer-orders.service.spec.ts`, `inventory.service.spec.ts`, `voucher.service.spec.ts` | TC-ORD-004..007 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/checkout/services/contracts/buyer-order.repository.ts`, `src/modules/checkout/data/prisma-buyer-order.repository.ts`, `src/modules/checkout/models/buyer-order.model.ts`, `src/modules/checkout/services/buyer-orders.service.ts`, `src/modules/checkout/storefront/controllers/buyer-orders.controller.ts`, `src/modules/checkout/storefront/dto/buyer-order.dto.ts`, `src/modules/checkout/storefront/mappers/buyer-order-response.mapper.ts`, `src/modules/checkout/checkout.module.ts`, `src/common/swagger/api-tags.ts` | `findPageByUser(userId, { page, limit, status? })`: `user_id` = người gọi, sắp `created_at DESC, id DESC` (index `(user_id, created_at)`), `itemCount` qua `_count`; mã Voucher đọc từ `checkout_quotes.input` (bảng của checkout), không từ `voucher_usages`; tag `Storefront — Orders` | — | rỗng: `data: []`; 400 `limit` > 100, `status` lạ |
| AC02 | như AC01 | `findByNumberForUser(code, userId)`: `orders` + `order_items` (bản chụp), mã Voucher từ Tính thử; không đọc catalog | — | — |
| AC03 | như AC01 | Lọc `order_number` **và** `user_id` trong một query; không thấy → `NotFoundError('Order not found')` | — | 404 |
| AC04 | `src/modules/checkout/models/order-transitions.ts`, `src/modules/checkout/services/buyer-orders.service.ts`, `src/modules/checkout/storefront/controllers/buyer-orders.controller.ts`, `src/common/errors/business-errors.ts`, `prisma/schema/schema.prisma`, `prisma/schema/enums.prisma`, `prisma/schema/identity.prisma`, `prisma/migrations/<ts>_order_cancel_history_and_voucher_release/migration.sql` | Bảng `(from, to, transition, actor, paymentMethods)`, chỉ T7; ngoài bảng → `ConflictError` `code: invalid_transition` (Q4); bảng `order_status_histories` + ghi T7 (Q6) | — | 409 |
| AC05 | `src/modules/inventory/services/inventory.service.ts`, `src/modules/inventory/services/contracts/inventory.repository.ts`, `src/modules/inventory/data/prisma-inventory.repository.ts`, `src/modules/voucher/services/voucher.service.ts`, `src/modules/voucher/services/contracts/voucher.repository.ts`, `src/modules/voucher/data/prisma-voucher.repository.ts`, `src/modules/inventory/services/admin-inventory.service.spec.ts`, `src/modules/inventory/services/inventory-overview.service.spec.ts` (fake `InventoryRepository` thêm 3 hàm của port) | `returnAwaitingDispatch(orderId)`: khoá tồn theo `variant_id` tăng, `quantity += n`, movement `CANCEL_RESTOCK`, xoá dòng chờ xuất. `releaseUsage(orderId)`: `released_at = now()` nếu null, giảm `used_count`; `countUsages` bỏ lượt đã trả. COD receivable: Q7 | — | không Voucher: bỏ qua |
| AC06 | `src/modules/checkout/services/buyer-orders.service.ts`, `src/modules/checkout/data/prisma-buyer-order.repository.ts` | `lockByNumberForUser(code, userId)` `FOR UPDATE`; không thấy → 404 như AC03 | — | 404 |
| AC07 | `src/modules/checkout/services/buyer-orders.service.ts`, `src/modules/checkout/data/prisma-buyer-order.repository.ts` | Một `TransactionRunner.run()`: khoá đơn → kiểm bảng → `updateStatusIf(id, from, to)`; 0 dòng → 409, không tác động kèm | — | 409 |

Docs (S2): `docs/canonical/architecture/modules/ordering.md` §2, §4; `docs/canonical/architecture/modules/inventory.md`; `docs/canonical/architecture/modules/pricing.md`; `docs/canonical/architecture/03-api.md` (mã `invalid_transition`); `docs/canonical/architecture/04-data-flows.md` (thứ tự khoá khi huỷ, review S4); ADR 0025 (mã mới); `docs/canonical/architecture/11-database.md` §5; `docs/canonical/testing/traceability.md` (US-402, US-403, BR-VCH-08, BR-INV-07); `docs/openapi/openapi.json` (`openapi:write`).

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `src/common/errors/business-errors.ts` | `ERROR_CODES` là danh sách chung (ADR 0025) | thêm một mã, mã cũ giữ | filter lỗi, auth, user-profile |
| `src/common/swagger/api-tags.ts` | tag chung | thêm một mục | Swagger, `openapi.ts` |
| `src/modules/inventory/services/inventory.service.ts` | class công khai của inventory | hàm cũ giữ | checkout, catalog |
| `src/modules/voucher/services/voucher.service.ts`, `prisma-voucher.repository.ts` | `countUsages` phải bỏ lượt đã trả | đơn chưa huỷ đếm như cũ | checkout (evaluate) |

## 2. Tests per AC

Test design: `.delivery/30-buyer-orders-view-and-cod-cancel/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/checkout/services/buyer-orders.service.spec.ts`: chuyển `page`/`limit`/`status` cho repo, trả `meta`<br>`test/storefront/checkout/buyer-orders.e2e-spec.ts`: TC-ORD-001 chỉ đơn của mình, mới nhất trước, trang 2, lọc `status`; 401; 403 Staff; 400 `limit` 101 | — | — | — |
| AC02 | `test/storefront/checkout/buyer-orders.e2e-spec.ts`: TC-ORD-002 đổi tên Sản phẩm và giá sau khi đặt, chi tiết vẫn tên, SKU, giá, phần Voucher lúc đặt | — | — | — |
| AC03 | `src/modules/checkout/services/buyer-orders.service.spec.ts`: repo trả null → 404<br>`test/storefront/checkout/buyer-orders.e2e-spec.ts`: TC-ORD-003 đơn Tài khoản khác và mã không có cùng 404, cùng body | — | — | — |
| AC04 | `src/modules/checkout/models/order-transitions.spec.ts`: bảng trạng thái × phương thức (state-transition)<br>`test/storefront/checkout/buyer-orders.e2e-spec.ts`: TC-ORD-004 `PLACED`, `CONFIRMED` → 200 `CANCELLED` + 1 dòng history T7; `PACKING`, `SHIPPING`, `CANCELLED` → 409 `invalid_transition`, đơn không đổi | — | — | — |
| AC05 | `src/modules/inventory/services/inventory.service.spec.ts`: `CANCEL_RESTOCK` delta dương, before/after, xoá chờ xuất<br>`src/modules/voucher/services/voucher.service.spec.ts`: trả lượt một lần; đơn không Voucher không làm gì<br>`test/storefront/checkout/buyer-orders.e2e-spec.ts`: TC-ORD-005 tồn về như trước đặt, 1 movement `CANCEL_RESTOCK`, hết chờ xuất, `used_count` −1, `released_at` có; Voucher `perBuyerLimit` 1 dùng lại được | — | — | — |
| AC06 | `test/storefront/checkout/buyer-orders.e2e-spec.ts`: TC-ORD-006 Khách hàng khác huỷ → 404, đơn, tồn, Voucher không đổi | — | — | — |
| AC07 | `src/modules/checkout/services/buyer-orders.service.spec.ts`: `updateStatusIf` trả false → 409, không gọi inventory/voucher<br>`test/system/order-cancel-race.e2e-spec.ts`: TC-ORD-007 hai huỷ đồng thời: một 200 một 409; tồn cộng một lần, 1 movement, `used_count` −1 một lần, 1 dòng history | — | — | — |

## 3. Test data (capability `real-api`)

Không dùng (capability tắt). Dữ liệu e2e tạo bằng `test/support/catalog-fixtures.ts`, `customer-account-e2e.ts`; `CONFIRMED`/`PACKING`/`SHIPPING` đặt thẳng bằng Prisma trong test (chưa có route Staff).

## 4. Shared-environment writes (approved at G1)

Không có. Migration chỉ chạy trên `be_demo_test` (và DB dev khi người dùng cho phép).

## 5. External requests

Không có.

## 6. Test → evidence map

`.delivery/30-buyer-orders-view-and-cod-cancel/evidence-map.json`: TC-ORD-001 → AC01, 002 → AC02, 003 → AC03, 004 → AC04, 005 → AC05, 006 → AC06, 007 → AC07.
