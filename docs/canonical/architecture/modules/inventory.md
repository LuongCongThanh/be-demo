# Module `inventory`

> Trạng thái: **Nháp** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../01-system.md`](../01-system.md). Nguồn nghiệp vụ: [business/04](../../business/04-business-rules.md) §3 (BR-INV-*), [business/03](../../business/03-user-stories.md) E7. Nhất quán: [../04-data-flows.md](../04-data-flows.md).

## 1. Trách nhiệm

- Sở hữu: Tồn kho theo Biến thể × Kho, Giữ hàng, Hàng chờ xuất, sổ biến động, Kiểm kê.
- Công thức: Số lượng bán được = Tồn kho − tổng Giữ hàng còn hiệu lực, không âm (BR-INV-02); Hàng trên kệ = Tồn kho + Hàng chờ xuất ([ADR 0010](../../adr/0010-stock-decremented-at-order-awaiting-dispatch.md)).

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.5](../11-database.md#45-inventory).

- `warehouses` — Kho (MVP một Kho)
- `inventory_levels` — Tồn kho và Giữ hàng theo Biến thể × Kho
- `inventory_reservations` — Giữ hàng 15 phút của đơn online
- `awaiting_dispatch_items` — Hàng chờ xuất theo đơn
- `inventory_movements` — sổ biến động tồn kho, chỉ thêm
- `stock_counts` — phiếu Kiểm kê

## 3. Interface cho module khác

Hàm không nhận `tx`: module gọi bọc lời gọi trong `TransactionRunner.run()` và adapter của `inventory` tự nhập vào giao dịch đang mở; khoá `inventory` theo `variant_id` tăng dần.

| Hàm                                           | Gọi ở                                                                                                                       |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `getSellable(variantIds)`                     | `catalog`, `cart`, `ordering` (Tính thử)                                                                                    |
| `reserve(orderId, lines, expiresAt)`          | T1 (online) — thiếu → lỗi kèm số còn (BR-INV-06)                                                                            |
| `decrementToAwaitingDispatch(orderId, lines)` | T2 (COD, BR-INV-04)                                                                                                         |
| `convertReservations(orderId)`                | T3 — `active → converted`, `on_hand -= q`, tạo Hàng chờ xuất; Giữ hàng đã quá hạn thì giữ lại nếu còn đủ (business/05 §4.1) |
| `releaseReservations(orderId, status)`        | T4 (`EXPIRED`), T5 (`RELEASED`)                                                                                             |
| `returnAwaitingDispatch(orderId)`             | T7, T9 (BR-INV-07)                                                                                                          |
| `clearAwaitingDispatch(orderId)`              | T10                                                                                                                         |
| `restockReturned(orderId                      | returnId, lines)`                                                                                                           | Staff xác nhận hàng về Kho (BR-INV-08): theo `orderId` (Hoàn hàng T12) → movement `return_to_sender`; theo `returnId` (Đổi trả, gọi khi Staff `decide`, không phải khi `receive`) → movement `return_restock` |

### 3.1. Đã triển khai (task 41, Ticket 51, Ticket 88)

`InventoryModule` export duy nhất `InventoryService` (`src/modules/inventory/services/inventory.service.ts`), hiện gồm. Giữ hàng là dòng `inventory_reservations`; Số lượng bán được trừ tổng dòng `ACTIVE` có `expires_at > clock_timestamp()`, đọc lúc truy vấn (không có bộ đếm):

| Hàm                                                           | Ý nghĩa                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getAvailability(variantIds, { lockForUpdate? })`             | Mỗi variant: `quantity`, `availableQuantity` (không âm); variant chưa có dòng tồn kho tính 0. `lockForUpdate` khoá dòng `inventory` theo `variant_id` tăng dần, chỉ có tác dụng trong `TransactionRunner.run()`                                                                                                                    |
| `createEmptyLevel(variantId)`                                 | Tạo dòng `inventory` tồn 0 cho Biến thể mới; catalog gọi trong cùng `TransactionRunner.run()` với việc tạo Biến thể (task 44).                                                                                                                                                                                                     |
| `commitStockForOrder(orderId, lines)`                         | Trừ tồn có điều kiện đủ hàng (`quantity >= số lượng + giữ hàng`), ghi mỗi Biến thể một movement `SALE` gắn `order_id`, `actor_user_id` null (BR-INV-09, Ticket 51), và tạo `awaiting_dispatch_items`; thiếu hàng ném `ConflictError` `Insufficient stock for variant <id>`                                                         |
| `reserve(orderId, lines, expiresAt)`                          | Khoá dòng tồn theo `variant_id` tăng dần, kiểm Số lượng bán được, tạo một Giữ hàng `ACTIVE` mỗi dòng hết hạn lúc `expiresAt` (caller tính). Thiếu → `InsufficientStockError` (một `ConflictError`) có `shortages: { variantId, available }[]`, không tạo dòng nào (BR-INV-06, Ticket 88)                                           |
| `convertReservations(orderId)`                                | Khoá Giữ hàng của đơn, rồi một câu `UPDATE` chỉ đổi khi mọi Biến thể còn dòng `ACTIVE` chưa hết hạn: thắng → `{ converted: true }` và trừ tồn, movement `SALE`, Hàng chờ xuất như `commitStockForOrder`; thua → `{ converted: false }`, không đổi gì (04-data-flows §3)                                                            |
| `releaseReservations(orderId, status)`                        | `ACTIVE → RELEASED` hoặc `EXPIRED`, ghi `resolved_at`; trả số dòng đã đổi, 0 khi bên chuyển đổi đã thắng                                                                                                                                                                                                                           |
| `returnAwaitingDispatch(orderId, actorUserId?)`               | Đơn huỷ trước Đang giao (BR-INV-07): cộng lại Hàng chờ xuất vào `quantity`, ghi mỗi Biến thể một movement `CANCEL_RESTOCK` gắn `order_id` và `actor_user_id` (Quản lý shop huỷ, Ticket 53; Khách hàng tự huỷ để null), rồi xoá `awaiting_dispatch_items` của đơn; đơn không còn Hàng chờ xuất thì không làm gì (Ticket 30)         |
| `clearAwaitingDispatch(orderId)`                              | T10 (BR-INV-10, Ticket 32): xoá `awaiting_dispatch_items` của đơn trong giao dịch của caller; Tồn kho không đổi (đã trừ lúc đặt), không ghi movement; gọi lặp không làm gì thêm                                                                                                                                                    |
| `restockReturned({ orderId, returnId? }, lines, actorUserId)` | Hàng trả về Kho (BR-INV-08, Ticket 34): cộng lại mỗi Biến thể và ghi một movement gắn đơn, `RETURN_TO_SENDER` (đơn Hoàn hàng, T14 chưa rời Kho; `checkout` gọi) hoặc `RETURN_RESTOCK` kèm `return_id` (Đổi trả; `returns-refunds` gọi khi quyết định). Không tự chống lặp: caller đổi trạng thái có điều kiện trong cùng giao dịch |

Các hàm còn lại trong bảng trên chưa có; `reserve`, `convertReservations`, `releaseReservations` chưa có caller (Ticket 29). Nơi gọi hiện tại:

- `catalog` gọi `createEmptyLevel` khi tạo Biến thể (task 44).
- `cart` gọi `getAvailability` để kẹp số lượng khi thêm hoặc sửa dòng giỏ (`cart.service.ts`, hàm `availableQuantity`).
- Ngược chiều, `inventory` đọc Biến thể của `catalog` và tên người thao tác của `user-profile` qua Port `VariantDirectory`, `ActorDirectory` trong `services/contracts/`, ghép ở `src/composition/inventory-directories.module.ts` ([ADR 0035](../../adr/0035-inventory-reads-catalog-and-profile-through-ports.md)); `inventory` không import module nghiệp vụ nào.
- `checkout` gọi `getAvailability` khi Tính thử, và với `lockForUpdate: true` khi đặt đơn (`checkout-calculator.service.ts`); sau khi tạo đơn COD gọi `commitStockForOrder` trong cùng giao dịch (`place-cod-order.service.ts`). Khách hàng huỷ đơn COD gọi `returnAwaitingDispatch` trong giao dịch đổi trạng thái (`buyer-orders.service.ts`). Consumer bàn giao trong worker gọi `clearAwaitingDispatch` cùng giao dịch T10 (`handover-completion.service.ts`, Ticket 32).

## 4. API

Route hiện có (`admin/controllers/inventory.controller.ts`, Swagger tag `Inventory`). Quyền riêng `OPERATIONS_INVENTORY_VIEW` và `OPERATIONS_INVENTORY_MANAGE`, cấp cho Admin và Staff (Ticket 51). `variantId`, `countId` không phải UUID → 400.

| Method | Path                                       | Quyền                         | Ghi chú                                                                                                                                                                                                                                                                                                                                                 |
| ------ | ------------------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/admin/inventory`                         | `OPERATIONS_INVENTORY_VIEW`   | Danh sách Tồn kho (US-702): `q` (một phần SKU hoặc tên Sản phẩm, không phân biệt hoa thường, dấu), `availableBelow` (số nguyên ≥ 0, chỉ Biến thể có Số lượng bán được nhỏ hơn số này), `page`, `limit`; sắp `sku`, `id`. Dòng: SKU, Sản phẩm, Size, Màu, `status`, `stockQuantity`, `reservedQuantity`, `awaitingDispatchQuantity`, `availableQuantity` |
| `GET`  | `/admin/inventory/movements`               | `OPERATIONS_INVENTORY_VIEW`   | Sổ biến động (US-703), mới nhất trước: lọc `variantId`, `from`, `to` (không tính), `type`; dòng có `sku`, `reason`, `note`, `orderId`, `actorUserId`, `actorName` (null khi hệ thống ghi)                                                                                                                                                               |
| `GET`  | `/admin/inventory/:variantId`              | `OPERATIONS_INVENTORY_VIEW`   | `stockQuantity`, `reservedQuantity`, `availableQuantity` (không âm), `maximumDecrease` của một Biến thể                                                                                                                                                                                                                                                 |
| `POST` | `/admin/inventory/:variantId/adjust`       | `OPERATIONS_INVENTORY_MANAGE` | Body `delta` (số nguyên khác 0), `reason` ∈ `RECEIPT`/`DAMAGED`/`SAMPLE`/`COUNT_CORRECTION`/`OTHER`, `note` (tối đa 500 ký tự, bắt buộc khi `OTHER`); giảm quá Số lượng bán được → 409 (BR-INV-11); ghi movement `RECEIPT` khi lý do `RECEIPT`, còn lại `ADJUSTMENT`                                                                                    |
| `POST` | `/admin/inventory/:variantId/counts`       | `OPERATIONS_INVENTORY_MANAGE` | Body `physicalCount` (số nguyên ≥ 0); tạo phiếu Kiểm kê                                                                                                                                                                                                                                                                                                 |
| `POST` | `/admin/inventory/counts/:countId/confirm` | `OPERATIONS_INVENTORY_MANAGE` | Xác nhận phiếu Kiểm kê (§5.1)                                                                                                                                                                                                                                                                                                                           |

Route `movements` khai trước `:variantId`. `RETURN_RESTOCK`, `RETURN_TO_SENDER` do `restockReturned` ghi (Ticket 34). `CANCEL_RESTOCK` do huỷ đơn ghi (Ticket 30, 53).

### 4.1. Cấu trúc source

`src/modules/inventory/`: `inventory.module.ts`; `models/inventory.model.ts` (type thuần); `services/` (`admin-inventory.service.ts` cho Back-office, không export; `inventory.service.ts` công khai; `contracts/inventory.repository.ts` là `abstract class` cho `inventory`, `inventory_movements`, `inventory_stock_counts`, `awaiting_dispatch_items`); `data/prisma-inventory.repository.ts` (dùng `TransactionHost`, chứa khoá `FOR UPDATE`); `services/inventory-overview.service.ts` (danh sách Tồn kho, sổ biến động) với Port `contracts/variant-directory.port.ts`, `contracts/actor-directory.port.ts`; `models/inventory-overview.model.ts`; `admin/controllers/inventory.controller.ts` (`/admin/inventory`) và `admin/dto/` (`inventory.dto.ts`, `inventory-list.dto.ts`, `inventory-movements.dto.ts`). Giao dịch mở bằng `TransactionRunner.run()`, lỗi ném `NotFoundError`/`ConflictError`.

## 5. Luồng

### 5.1. Kiểm kê (BR-INV-12)

Mỗi thay đổi Tồn kho ghi một dòng `inventory_movements` với `type` ∈ `RECEIPT`/`ADJUSTMENT`/`STOCK_COUNT`/`SALE`/`CANCEL_RESTOCK`/`RETURN_RESTOCK`/`RETURN_TO_SENDER`, `reason` và `note` khi có, `order_id` khi đơn gây ra, `actor_user_id` null khi hệ thống ghi. Xác nhận Kiểm kê ghi `STOCK_COUNT` với lý do `COUNT_CORRECTION`.

Preview không khoá. Xác nhận: khoá dòng `inventory` → đọc lại phiếu sau khoá (phiếu đã xác nhận, kể cả do request song song vừa xác nhận, thì trả phiếu đó, không điều chỉnh lần hai) → chênh lệch = số đếm − (`quantity` + Hàng chờ xuất của Biến thể) tính **lúc xác nhận** → nếu giảm vượt Số lượng bán được thì `409` (`ConflictError`) kèm số tối đa → xác nhận phiếu có điều kiện `confirmed_at IS NULL` (không cập nhật được dòng nào thì phiếu đã xác nhận, trả phiếu đó) → cập nhật `quantity`, ghi `inventory_stock_counts` và movement `stock_count`.

```mermaid
stateDiagram-v2
    [*] --> active: T1 reserve
    active --> converted: T3 thanh toán
    active --> released: T5 Người mua huỷ
    active --> expired: T4 hết 15 phút
    expired --> converted: tiền về muộn, còn đủ hàng (business/05 §4.1)
```

## 6. Sự kiện

Không phát; mọi thay đổi được gọi đồng bộ trong `TransactionRunner.run()` của module điều phối.

## 7. Job

Hết hạn Giữ hàng chạy trong job huỷ đơn của `ordering` ([ordering.md](./ordering.md) §8), không có job riêng.

## 8. Bao phủ

BR-INV-01–12; US-701–703; ADR 0003, ADR 0010.

## 9. Câu hỏi mở

- ~~Danh sách lý do điều chỉnh cố định hay Quản lý shop nhập tự do?~~ Chốt 2026-12-02: danh sách cố định `RECEIPT`, `DAMAGED`, `SAMPLE`, `COUNT_CORRECTION`, `OTHER` (bắt buộc ghi chú); Nhập kho là lý do `RECEIPT` của Điều chỉnh tồn kho, không có operation riêng. Đã làm trong Ticket 51 (gộp 65); movement cũ được chuyển trong migration `inventory_movement_type_and_order`.
