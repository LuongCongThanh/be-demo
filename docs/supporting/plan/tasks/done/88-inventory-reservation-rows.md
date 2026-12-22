---
status: done
pr: #346
blocked-by:
  - 51-order-stock-movements-and-inventory-history
  - 55-checkout-transaction-hardening
---

# Giữ hàng bằng bản ghi `inventory_reservations`, bỏ bộ đếm `reserved_quantity`

## Yêu cầu

**Blocked by:** 51-order-stock-movements-and-inventory-history, 55-checkout-transaction-hardening (cùng sửa `inventory`, `checkout` và `schema.prisma`; map COD quyết định 15)

**Nguồn:** [ADR 0003](../../../../canonical/adr/0003-inventory-reservations-and-transactional-outbox.md). Ticket 85 ghi lại rằng code dùng bộ đếm, đúng phương án ADR đã loại; người dùng chốt ngày 2026-12-07: code theo ADR.

### Vấn đề

ADR 0003 quyết định Giữ hàng là bản ghi `inventory_reservations` có hạn 15 phút, và loại phương án "chỉ cập nhật bộ đếm `reserved_quantity`". Code có đúng bộ đếm đó và chưa có bản ghi nào:

- `prisma/schema/schema.prisma:235` `Inventory.reservedQuantity`; `:251-252` `InventoryMovement.beforeReserved`/`afterReserved` chép lại bộ đếm.
- Chưa có code nào tăng hay giảm bộ đếm; nó luôn 0 (`createLevel` ở `inventory/infrastructure/prisma-inventory.repository.ts:39`, `prisma/seed.ts:255`).

Chỗ đọc hoặc ghi bộ đếm (không tính `src/generated`):

| File                                                                  | Dòng                            | Dùng làm gì                                                                           |
| --------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------- |
| `src/modules/inventory/models/inventory.model.ts`                     | 5, 45-46                        | Kiểu `InventoryLevel.reservedQuantity`, `NewInventoryMovement.before/afterReserved`   |
| `src/modules/inventory/services/contracts/inventory.repository.ts`    | 17-18                           | `decrementIfSufficient(variantId, quantity, reservedQuantity)`                        |
| `src/modules/inventory/data/prisma-inventory.repository.ts`           | 35, 39, 46-48                   | Đọc mức tồn, tạo dòng 0, điều kiện trừ `quantity >= qty + reserved`                   |
| `src/modules/inventory/services/inventory.service.ts`                 | 10, 24-25, 34-35, 40, 66        | `getAvailability` (`available = quantity − reserved`), `commitStockForOrder`          |
| `src/modules/inventory/services/admin-inventory.service.ts`           | 25, 40-41, 78, 105-106, 118-123 | Điều chỉnh, Kiểm kê, response `GET /admin/inventory/:variantId` có `reservedQuantity` |
| `src/modules/checkout/models/checkout.model.ts`                       | 41                              | `CheckoutLine.reservedQuantity`                                                       |
| `src/modules/checkout/services/checkout-calculator.service.ts`        | 55, 74, 124                     | Chép số giữ vào dòng Tính thử, bỏ khỏi fingerprint                                    |
| `src/modules/checkout/storefront/mappers/checkout-response.mapper.ts` | 14                              | Bỏ trường khỏi response                                                               |
| `src/modules/catalog/product/testing/product-test-services.ts`        | 34                              | Fixture test                                                                          |
| `prisma/seed.ts`                                                      | 255                             | Seed                                                                                  |

Test chạm bộ đếm: `inventory/application/admin-inventory.service.spec.ts`, `checkout/application/checkout.spec.ts`, `catalog/product/infrastructure/admin-product.service-lifecycle.spec.ts`, `test/admin/inventory/inventory.e2e-spec.ts`, `test/admin/catalog/products.e2e-spec.ts`, `test/storefront/cart/cart.e2e-spec.ts`, `test/system/stock-count-confirm-race.e2e-spec.ts`. API Contract không khai `reservedQuantity` (`docs/openapi/openapi.json`); CMS và Storefront không đọc trường này.

### Hành vi mong đợi

- Bảng `inventory_reservations` theo [11-database.md §4.5](../../../../canonical/architecture/11-database.md#inventory_reservations), bỏ `warehouse_id` vì source chưa có Kho: `order_id`, `variant_id`, `quantity > 0`, `status` (`active`, `converted`, `released`, `expired`), `expires_at`, `resolved_at`; partial UK `(order_id, variant_id) WHERE status = 'active'`; IX `(status, expires_at)`.
- Số lượng bán được = `inventory.quantity` − tổng `quantity` của Giữ hàng `active` có `expires_at > clock_timestamp()` (BR-INV-02).
- `InventoryService` (module `inventory` sở hữu bảng) có thêm, đều chạy trong transaction của caller:
  - `reserve(orderId, lines, expiresAt)`: khoá dòng `inventory` theo `variant_id` tăng dần, kiểm Số lượng bán được, tạo Giữ hàng `active`; thiếu hàng → lỗi kèm Biến thể thiếu (BR-INV-06).
  - `convertReservations(orderId)`: một câu `UPDATE … SET status = 'converted' WHERE order_id = :o AND status = 'active' AND expires_at > clock_timestamp()`, rồi trừ Tồn kho và ghi Hàng chờ xuất như `commitStockForOrder`. Số dòng đổi khác số dòng của đơn → trả kết quả "thua" để caller xử lý theo [04-data-flows.md §3](../../../../canonical/architecture/04-data-flows.md#3-cuộc-đua-thanh-toán--hết-hạn-giữ-hàng).
  - `releaseReservations(orderId, reason)`: `active → released` hoặc `active → expired`, có điều kiện `status = 'active'`.
  - Hai bên (thanh toán và hết hạn) chỉ một bên thắng nhờ điều kiện `status = 'active'` trên cùng dòng.
- Bỏ `inventory.reserved_quantity`, `inventory_movements.before_reserved`, `after_reserved` bằng migration. `GET /admin/inventory/:variantId` giữ trường `reservedQuantity`, tính từ tổng Giữ hàng `active` còn hạn.
- `expires_at` do caller truyền vào. Nếu [Ticket 86](../todo/86-clock-port.md) đã merge, caller tính bằng `Clock`.

### Việc cần làm

- [x] Migration tạo `inventory_reservations` và bỏ ba cột bộ đếm; `prisma migrate diff` sạch.
- [x] `InventoryRepository` và adapter Prisma: tạo, đổi trạng thái có điều kiện, tính tổng Giữ hàng `active`; bỏ tham số `reservedQuantity` của `decrementIfSufficient`.
- [x] `InventoryService.reserve`, `convertReservations`, `releaseReservations`; `getAvailability` và `AdminInventoryService` tính từ bản ghi.
- [x] Bỏ `reservedQuantity` khỏi `CheckoutLine` hoặc thay bằng số tính từ bản ghi; fingerprint Tính thử không đổi (Ticket 75).
- [x] Sửa fixture, seed và các test trong danh sách trên.
- [x] Sửa tài liệu: ADR 0003 mục Trạng thái triển khai, [04-data-flows.md](../../../../canonical/architecture/04-data-flows.md#2-ba-đại-lượng-tồn-kho) §2 (bỏ câu "lưu bộ đếm `reserved` để đọc O(1)" và khối "Chưa triển khai" phần Giữ hàng), [modules/inventory.md](../../../../canonical/architecture/modules/inventory.md) §3, [11-database.md §7](../../../../canonical/architecture/11-database.md#7-schema-hiện-tại-khác-mục-tiêu).

### Tiêu chí hoàn tất

- [x] `grep -rn "reservedQuantity\|reserved_quantity\|beforeReserved" src prisma/schema prisma/seed.ts` chỉ còn trường `reservedQuantity` của response Tồn kho, tính từ bản ghi.
- [x] Hai request cùng giữ món cuối: đúng một thành công, Số lượng bán được không âm.
- [x] Chuyển đổi và hết hạn chạy cùng lúc trên một đơn: đúng một bên đổi được dòng `active`.
- [x] Đặt đơn COD không đổi hành vi; response Checkout và Swagger diff rỗng.
- [x] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt.

### Ngoài phạm vi

- Outbox, worker, BullMQ: [Ticket 35](../todo/35-order-notifications.md).
- Đặt đơn online, IPN, Đối soát, job huỷ đơn `PENDING_PAYMENT` quá hạn: [Ticket 29](../todo/29-online-payment/spec.md) (phần 02, 03). Ticket này chỉ làm phần Tồn kho mà Ticket 29 gọi.
- Kho nhiều vị trí (`warehouses`).
- Ghi movement khi trừ kho cho đơn: [Ticket 51](51-order-stock-movements-and-inventory-history.md).

### Liên quan tới Ticket khác

- **Ticket 29**: phần 02 ghi "Bảng `inventory_reservations`". Ticket này giao bảng và API Tồn kho; phần 02 nên dùng lại thay vì tạo bảng riêng. Không phụ thuộc ngược: Ticket này không cần đơn online để làm và kiểm.
- **Ticket 51**: cùng sửa `commitStockForOrder` và cột của `inventory_movements`. Ticket merge sau rebase theo Ticket merge trước; Ticket 51 không ghi `before_reserved`/`after_reserved` nếu Ticket này đã merge.
- **Ticket 30**: không chạm Tồn kho, không chồng nhau.
- **Ticket 86**: không bắt buộc; xem `expires_at` ở trên.

### Cách kiểm thử

Theo [testing/strategy.md](../../../../canonical/testing/strategy.md):

- Unit domain: Số lượng bán được từ Tồn kho và danh sách Giữ hàng (không âm, bỏ Giữ hàng hết hạn). Property-based cho BR-INV-02.
- Unit application: `InventoryService` với fake in-memory của `InventoryRepository`; thiếu hàng trả đúng Biến thể thiếu.
- Integration DB (`test/system/`): partial UK, CHECK `quantity > 0`, rollback khi một dòng thiếu không để lại Giữ hàng mồ côi. Hết hạn kiểm bằng `expiresAt` truyền vào (quá khứ, tương lai), không sửa timestamp trong DB.
- Đồng thời (`test/system/inventory-reservation-race.e2e-spec.ts`): hai `reserve` món cuối; `convertReservations` với `releaseReservations` cùng đơn. Request song song thật sau một barrier.
- API: `GET /admin/inventory/:variantId` trả `reservedQuantity` đúng tổng Giữ hàng `active`.

## Kết quả

- PR #346. Giữ hàng là bản ghi `inventory_reservations` (`ACTIVE`, `CONVERTED`, `RELEASED`, `EXPIRED`; một dòng `ACTIVE` mỗi đơn × Biến thể; `quantity > 0`; `created_at`, `updated_at`). Bỏ `inventory.reserved_quantity` và `inventory_movements.before_reserved`/`after_reserved`.
- `InventoryService.reserve`, `convertReservations`, `releaseReservations` chạy trong giao dịch của caller; chưa có caller (Ticket 29). Số lượng bán được trừ Giữ hàng `ACTIVE` có `expires_at > clock_timestamp()`, không âm. Chuyển đổi và hết hạn cùng lúc chỉ một bên thắng.
- `reservedQuantity` của API Tồn kho nay tính từ bản ghi; checkout COD, fingerprint Tính thử và `openapi.json` không đổi.
- Phiên DB của app chạy ở UTC (`PrismaPg` `options: '-c TimeZone=UTC'`), chủ dự án chọn ngày 2026-12-22: trên DB đặt múi giờ khác UTC, `expires_at` lệch so với `clock_timestamp()`. Dữ liệu ghi trước thay đổi này trên DB không dùng UTC đọc ra lệch.
- Chưa làm: test property-based cho BR-INV-02 (chưa có `fast-check`, spec Q6; thay bằng unit dạng bảng); BR-INV-06 tầng API (đặt đơn online trả Biến thể thiếu) chờ Ticket 29. Chủ dự án chấp nhận đóng Ticket với hai khoảng trống này ngày 2026-12-22.
- Kiểm tra: unit 286/286 (23 file liên quan), e2e 134/134 (8 spec, gồm 2 spec race); traceability BR-INV-02 (hai dòng), BR-INV-06 ghi `PASS` kèm phần còn thiếu.
