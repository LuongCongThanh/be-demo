# Module `inventory`

> Trạng thái: **Nháp** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../02-modules.md`](../02-modules.md). Nguồn nghiệp vụ: [business/04](../../business/04-business-rules.md) §3 (BR-INV-*), [business/03](../../business/03-user-stories.md) E7. Nhất quán: [../04-data-consistency.md](../04-data-consistency.md).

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

| Hàm                                           | Gọi ở                                                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `getSellable(variantIds)`                     | `catalog`, `cart`, `ordering` (Tính thử)                                                                               |
| `reserve(orderId, lines)`                     | T1 (online) — thiếu → lỗi kèm số còn (BR-INV-06)                                                                       |
| `decrementToAwaitingDispatch(orderId, lines)` | T2 (COD, BR-INV-04)                                                                                                    |
| `consumeReservation(orderId)`                 | T3 — `on_hand -= q`, `reserved -= q`, tạo Hàng chờ xuất; Giữ hàng đã quá hạn thì giữ lại nếu còn đủ (business/05 §4.1) |
| `releaseReservation(orderId)`                 | T4, T5                                                                                                                 |
| `returnAwaitingDispatch(orderId)`             | T7, T9 (BR-INV-07)                                                                                                     |
| `clearAwaitingDispatch(orderId)`              | T10                                                                                                                    |
| `restockReturned(orderId                      | returnId, lines)`                                                                                                      | Staff xác nhận hàng về Kho (BR-INV-08): theo `orderId` (Hoàn hàng T12) → movement `return_to_sender`; theo `returnId` (Đổi trả, gọi khi Staff `decide`, không phải khi `receive`) → movement `return_restock` |

### 3.1. Đã triển khai (task 41)

`InventoryModule` export duy nhất `InventoryService` (`src/modules/inventory/application/inventory.service.ts`), hiện gồm:

| Hàm                                               | Ý nghĩa                                                                                                                                                                                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getAvailability(variantIds, { lockForUpdate? })` | Mỗi variant: `quantity`, `reservedQuantity`, `availableQuantity` (không âm); variant chưa có dòng tồn kho tính 0. `lockForUpdate` khoá dòng `inventory` theo `variant_id` tăng dần, chỉ có tác dụng trong `TransactionRunner.run()` |
| `createEmptyLevel(variantId)`                     | Tạo dòng `inventory` 0/0 cho Biến thể mới; catalog gọi trong cùng `TransactionRunner.run()` với việc tạo Biến thể (task 44).                                                                                                        |
| `commitStockForOrder(orderId, lines)`             | Trừ tồn có điều kiện đủ hàng (`quantity >= số lượng + giữ hàng`) và tạo `awaiting_dispatch_items`; thiếu hàng ném `ConflictError` `Insufficient stock for variant <id>`                                                             |

Các hàm còn lại trong bảng trên chưa có. Nơi gọi hiện tại:

- `catalog` gọi `createEmptyLevel` khi tạo Biến thể (task 44).
- `cart` gọi `getAvailability` để kẹp số lượng khi thêm hoặc sửa dòng giỏ (`cart.service.ts`, hàm `availableQuantity`).
- `checkout` gọi `getAvailability` khi Tính thử, và với `lockForUpdate: true` khi đặt đơn (`checkout-calculator.service.ts`); sau khi tạo đơn COD gọi `commitStockForOrder` trong cùng giao dịch (`place-cod-order.service.ts`).

## 4. API

Route hiện có (`admin/controllers/inventory.controller.ts`). Module chưa có Quyền riêng: các route dùng lại Quyền của Sản phẩm `CATALOG_PRODUCT_VIEW` và `CATALOG_PRODUCT_MANAGE`.

| Method | Path                                       | Quyền                    | Ghi chú                                                                                                                              |
| ------ | ------------------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/admin/inventory/:variantId`              | `CATALOG_PRODUCT_VIEW`   | Tồn kho, Giữ hàng, Số lượng bán được của một Biến thể                                                                                |
| `POST` | `/admin/inventory/:variantId/adjust`       | `CATALOG_PRODUCT_MANAGE` | Body `delta` (số nguyên khác 0), `reason` (chuỗi tự do, ít nhất 3 ký tự); giảm quá Số lượng bán được → 409 (BR-INV-11); ghi movement |
| `POST` | `/admin/inventory/:variantId/counts`       | `CATALOG_PRODUCT_MANAGE` | Body `physicalCount` (số nguyên ≥ 0); tạo phiếu Kiểm kê                                                                              |
| `POST` | `/admin/inventory/counts/:countId/confirm` | `CATALOG_PRODUCT_MANAGE` | Xác nhận phiếu Kiểm kê (§5.1)                                                                                                        |

Thiết kế đích còn thiếu: danh sách Tồn kho lọc dưới ngưỡng (US-702) và lịch sử biến động ([Ticket 65](../../../supporting/plan/tasks/todo/65-inventory-list-movement-history/spec.md)); lý do điều chỉnh theo danh sách cố định (§9); Quyền riêng cho Tồn kho.

### 4.1. Cấu trúc source

`src/modules/inventory/`: `inventory.module.ts`; `domain/inventory.model.ts` (type thuần); `application/` (`admin-inventory.service.ts` cho Back-office, không export; `inventory.service.ts` công khai; `ports/inventory.repository.ts` là `abstract class` cho `inventory`, `inventory_movements`, `inventory_stock_counts`, `awaiting_dispatch_items`); `infrastructure/prisma-inventory.repository.ts` (dùng `TransactionHost`, chứa khoá `FOR UPDATE`); `admin/controllers/inventory.controller.ts` (`/admin/inventory`) và `admin/dto/inventory.dto.ts`. Giao dịch mở bằng `TransactionRunner.run()`, lỗi ném `NotFoundError`/`ConflictError`.

## 5. Luồng

### 5.1. Kiểm kê (BR-INV-12)

Mỗi thay đổi Tồn kho ghi một dòng `inventory_movements` với `type` ∈ `receipt`/`adjustment`/`stock_count`/`sale`/`cancel_restock`/`return_restock`/`return_to_sender`.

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

- ~~Danh sách lý do điều chỉnh cố định hay Staff nhập tự do?~~ Chốt 2026-12-02 (workspace `phase-0-decisions` ticket 03): danh sách cố định `RECEIPT`, `DAMAGED`, `SAMPLE`, `COUNT_CORRECTION`, `OTHER` (bắt buộc ghi chú); Nhập kho là lý do `RECEIPT` của Điều chỉnh tồn kho, không có operation riêng. Làm trong task 65.
