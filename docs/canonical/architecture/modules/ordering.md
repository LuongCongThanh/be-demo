# Module `ordering`

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../../business/05-order-lifecycle.md`](../../business/05-order-lifecycle.md), [`../../business/04-business-rules.md`](../../business/04-business-rules.md) §5. Nhất quán dữ liệu: [`../04-data-flows.md`](../04-data-flows.md). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Sở hữu: Tính thử (`checkout_quotes`), Đơn hàng (`orders`), Dòng đơn hàng bản chụp (`order_items`), lịch sử trạng thái, Cờ cần xử lý trên đơn (`order_flags`).
- Không sở hữu nhưng điều phối: lượt dùng Voucher (`voucher_usages`, thuộc `pricing` — gọi `pricing.recordUsage`/`releaseUsage`).
- Điều phối checkout: gọi `catalog` (giá áp dụng), `cart`, `inventory` (giữ/trừ), `pricing` (Voucher), `fulfillment` (phí GHN), `payments` (tạo Thanh toán) — **qua interface của module đó, trong cùng transaction DB** (`ordering` mở `TransactionRunner.run()` một lần; adapter của module chủ bảng tự nhập vào giao dịch đó, không truyền `tx`), không truy cập bảng của module khác trực tiếp ([../01-system.md](../01-system.md)).
- Không sở hữu: Thanh toán (`payments`), Hoàn tiền (`refunds-returns`), Vận đơn (`fulfillment`), Đổi trả (`refunds-returns`), Tồn kho (`inventory`). Các module đó báo kết quả về bằng lệnh chuyển trạng thái của `ordering`.

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.6](../11-database.md#46-ordering).

- `checkout_quotes` — bản Tính thử có hạn
- `orders` — Đơn hàng
- `order_items` — bản chụp dòng đơn lúc đặt
- `order_status_histories` — lịch sử chuyển trạng thái Đơn
- `order_flags` — cờ cần Staff xử lý

`idempotency_keys` (chống tạo trùng khi retry) là hạ tầng dùng chung ([`../01-system.md`](../01-system.md#7-quyền-sở-hữu-dữ-liệu) §7), `ordering` chỉ dùng với scope `checkout.place-order`.

## 3. State machine

Trạng thái và chuyển T1–T14 theo [`05-order-lifecycle.md`](../../business/05-order-lifecycle.md) §1–3. Cài đặt:

- Một bảng chuyển trạng thái khai báo duy nhất trong code: `(from, to, transitionId, allowedActors, guard)`. **Mọi cặp không có trong bảng bị từ chối** (`409 INVALID_TRANSITION`).
- Mỗi chuyển chạy trong một transaction: khoá dòng Order `FOR UPDATE` → kiểm tra `status` hiện tại và guard → `UPDATE orders SET status=:to WHERE id=:id AND status=:from` → tác động kèm theo (Tồn kho, Voucher, Hoàn tiền, khoản thu COD) → ghi history + outbox event `ordering.<transition>`.
- Actor: `customer` (T5, T7 trước `PACKING`), `staff` (T6–T9, T14; lý do bắt buộc với T7-bởi-Staff, T9, T14), `system` (T3, T4, T10–T13).
- Trạng thái cuối `COMPLETED`, `CANCELLED`, `RETURNED_TO_SENDER` không có chuyển ra.

| T      | Tác động kèm theo (module được gọi)                                                                                                                                                                                                                                                                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1     | `inventory.reserve`, `pricing.recordUsage`, `payments.createPending`                                                                                                                                                                                                                                                                                                       |
| T2     | `inventory.decrementToAwaitingDispatch`, `pricing.recordUsage`, `payments.createCodReceivable`; event email                                                                                                                                                                                                                                                                |
| T3     | `inventory.consumeReservation`; event email                                                                                                                                                                                                                                                                                                                                |
| T4, T5 | `inventory.releaseReservation`, `pricing.releaseUsage`; không email (BR-NTF-01)                                                                                                                                                                                                                                                                                            |
| T7, T9 | `inventory.returnAwaitingDispatch`, `pricing.releaseUsage`, `refunds-returns.requestFullRefund` nếu online đã trả / `payments.cancelCodReceivable`; event email                                                                                                                                                                                                            |
| T10    | Đã có (Ticket 32): consumer của `checkout` chuyển sau khi `fulfillment.createShipment` tạo xong; `inventory.clearAwaitingDispatch` cùng giao dịch; mã Vận đơn ở `shipments`; email ở Ticket 35                                                                                                                                                                             |
| T11    | Đã có (Ticket 128): worker `checkout` chuyển khi GHN báo `delivered`; ghi `delivered_at` = thời điểm GHN báo đã giao; COD: `payments.markCodCollected` cùng giao dịch; event email ở Ticket 35                                                                                                                                                                             |
| T12    | Đã có (Ticket 128): worker `checkout` chuyển khi GHN báo hoàn (`return*`); COD: `payments.cancelCodReceivable` cùng giao dịch; online: `refunds-returns.requestFullRefund` ở Ticket 106; "cần nhận lại hàng" suy từ trạng thái và `orders.restocked_at`, xác nhận nhập lại: `POST /admin/orders/:id/restock` (Ticket 34)                                                   |
| T13    | Đã có (Ticket 33): job worker `checkout.complete-delivered-orders` mỗi giờ; guard: `delivered_at + 7×24h <= now`; ghi `completed_at` = lúc chốt Doanh thu (BR-REV-01). Đơn còn Đổi trả đang mở (`refunds-returns.hasOpen`, hỏi sau khi khoá đơn) giữ `DELIVERED`, lượt sau xét lại (Ticket 34)                                                                             |
| T14    | Đã có cho đơn COD (Ticket 33): cần Cờ `shipment_exception` còn mở và GHN chưa báo đã giao/hoàn (`fulfillment.hasDeliveryResult`); như T12 nhưng **không** trả lượt Voucher (BR-VCH-08); Staff chọn "chưa rời Kho" hay "mất/hư" (`orders.goods_at_cancel`, không cộng tồn); gỡ Cờ đó; outbox `ordering.order-cancelled` để worker huỷ Vận đơn ở GHN. Đơn online: Ticket 106 |

## 4. API

Prefix `/api/v1` ([ADR 0002](../../adr/0002-uri-versioned-api-contract.md)). Chi tiết quy ước ở [../03-api.md](../03-api.md).

Đã có: `POST /checkout/quote`, `POST /checkout/orders/COD` (`checkout/storefront/controllers/checkout.controller.ts`); `GET /me/orders` (lọc `status` tuỳ chọn), `GET /orders/:code`, `POST /orders/:code/cancel` (`checkout/storefront/controllers/buyer-orders.controller.ts`, Ticket 30). `:code` là Mã đơn; đơn không thuộc người gọi, kể cả đơn lịch sử chưa gắn Tài khoản, trả `404 Order not found` như Mã đơn không có. Back-office (`checkout/admin/controllers/admin-orders.controller.ts`, Ticket 53): `GET /admin/orders` (lọc `status`, `paymentMethod`, `flag` là loại Cờ chưa gỡ, `awaitingRestock=true` là đơn có hàng chờ nhập lại Kho: Hoàn hàng, hoặc T14 với `NOT_LEFT_WAREHOUSE`, chưa có `restocked_at` (US-607), `from` gồm, `to` không gồm, `q` khớp đúng Mã đơn hoặc SĐT liên hệ, `customerId`; cần `OPERATIONS_ORDER_VIEW`), `GET /admin/orders/:id` (`:id` là UUID; có `statusHistory` kèm `actorName`, `allowedActions` rỗng khi thiếu `OPERATIONS_ORDER_MANAGE`, `openFlags` là các Cờ chưa gỡ kèm `details`, `goodsAtCancel` chỉ có ở đơn huỷ T14, `previousReturnedToSenderCount` chỉ với đơn COD, đơn online là `null`; mỗi lần mở ghi lịch sử truy cập `VIEW_ORDER`, còn `q` là SĐT ở danh sách ghi `SEARCH_BY_PHONE`, CMP-07, Ticket 116; route chuyển trạng thái trả chi tiết mà không ghi), `POST /admin/orders/:id/confirm` (T6), `/:id/start-packing` (T8), `/:id/cancel` (T7, T9, T14; `reason` bắt buộc 1–500 ký tự; `goods` `NOT_LEFT_WAREHOUSE`/`LOST_OR_DAMAGED` bắt buộc ở T14, huỷ khác gửi `goods` → 400), `/:id/flags/:flagId/resolve` (gỡ Cờ; đã gỡ → `409 flag_already_resolved`), `/:id/restock` (US-607, Ticket 34: cộng lại Tồn kho đúng một lần, movement `RETURN_TO_SENDER`, audit `order.restock`, không đổi trạng thái; không có gì chờ nhập lại → `409 restock_not_awaited`; đơn T14 còn Cờ `shipment_exception` mở, như khi GHN không cho huỷ Vận đơn → `409 shipment_exception_open`), `PATCH /admin/orders/:id/contact` (mục 5.4), và hàng loạt `POST /admin/orders/confirm`, `/admin/orders/start-packing` với `{ orderIds }` (1–100 UUID không trùng; mỗi đơn một transaction và một kết quả `{ orderId, ok, status?, error? }`). Các route ghi cần `OPERATIONS_ORDER_MANAGE`. Bảng chuyển (`checkout/models/order-transitions.ts`) có T6, T7 (Khách hàng và Staff), T8, T9, T14, chỉ với đơn COD, và T10, T11, T12, T13 (`SYSTEM`, COD và online): chuyển khác và đơn online trả `409` `code: invalid_transition`. Bàn giao `POST /admin/orders/:id/hand-over` ([Ticket 32](../../../supporting/plan/tasks/done/32-ghn-fulfillment.md)) khoá đơn `PACKING`, gọi `fulfillment.requestHandover` (COD = Tổng tiền với đơn COD, 0 với đơn online) và ghi audit `order.hand-over`, trả `202` chi tiết đơn vẫn `PACKING`; đơn không `PACKING` → `409 invalid_transition`, Vận đơn đang tạo hoặc đã tạo → `409 shipment_in_progress`. Consumer `fulfillment.handover-requested` trong worker (`checkout-worker.module.ts`) tạo Vận đơn rồi chuyển T10 và xoá Hàng chờ xuất; GHN từ chối → Cờ `shipment_creation_failed` (`details.error`, thêm `details.reason = ghn_ward_unmapped` khi có thể do phường chưa ánh xạ sang GHN), đơn giữ `PACKING`. Ánh xạ phường/xã sang GHN của Admin (`GET`, `PUT /admin/ghn-ward-mappings`, `checkout/admin/controllers/admin-ghn-ward-mappings.controller.ts`, Ticket 129) nằm ở `checkout` vì ghép số đơn có Cờ với ánh xạ của `fulfillment` ([fulfillment.md §10.2](fulfillment.md#102-địa-chỉ-2-cấp-và-ánh-xạ-sang-ghn)). Huỷ khi Vận đơn `creating`/`creation_unknown` → `409 shipment_creation_pending`. Trạng thái GHN ([Ticket 128](../../../supporting/plan/tasks/done/128-ghn-status-reconciliation.md), [fulfillment.md §5.2](fulfillment.md#52-cập-nhật-trạng-thái-giao)): job worker `checkout.apply-shipment-events` chuyển T11 (ghi `delivered_at`, COD gọi `payments.markCodCollected`) và T12 (COD gọi `payments.cancelCodReceivable`) với actor `SYSTEM`, hoặc gắn Cờ `shipment_exception` (`details.ghnStatus`) khi GHN báo sự cố, đơn giữ `SHIPPING`; Đối soát (`checkout.reconcile-shipments`) chuyển T10 cho Vận đơn `creation_unknown` mà GHN đã tạo, hoặc gắn Cờ `shipment_creation_failed` sau 24 giờ không thấy. Mỗi lần chuyển ghi một dòng `order_status_histories` (actor `BUYER` hoặc `STAFF`, có `reason` khi Staff huỷ); chuyển của Staff còn ghi audit `order.confirm`, `order.start-packing`, `order.cancel` (entity `order`, before/after `{ status }`; T14 thêm `goodsAtCancel`), gỡ Cờ ghi `order.flag-resolve`. Đặt đơn COD (T2) tạo Khoản thu COD `PENDING` trong cùng giao dịch (`payments.createCodReceivable`, [Ticket 126](../../../supporting/plan/tasks/done/126-cod-receivables.md)). Huỷ trả Hàng chờ xuất, lượt Voucher và huỷ Khoản thu COD (`payments.cancelCodReceivable`) đúng một lần, kể cả khi nhiều request đồng thời (khoá `FOR UPDATE` trên đơn). Sự kiện outbox đầu tiên là của bàn giao (hạ tầng từ [Ticket 125](../../../supporting/plan/tasks/done/125-transactional-outbox.md)); chưa có email ([Ticket 35](../../../supporting/plan/tasks/todo/35-order-notifications.md)). Chưa triển khai: huỷ online T5 ([Ticket 106](../../../supporting/plan/tasks/todo/106-buyer-cancellation-online.md)); Hoàn tiền đơn online ở T12 ([Ticket 106](../../../supporting/plan/tasks/todo/106-buyer-cancellation-online.md)).

| Method  | Path                                                                      | Actor    | Ghi chú                                                                                     |
| ------- | ------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `POST`  | `/checkout/quote`                                                         | customer | Tạo Tính thử có hạn từ Giỏ hàng, địa chỉ + Voucher; không giữ hàng                          |
| `POST`  | `/checkout/orders/COD`                                                    | customer | Đặt đơn COD từ `quoteId`; bắt buộc `Idempotency-Key`                                        |
| `GET`   | `/orders/:code`                                                           | owner    | Chỉ chủ Tài khoản của Đơn hàng                                                              |
| `POST`  | `/orders/:code/cancel`                                                    | owner    | T5, T7                                                                                      |
| `GET`   | `/me/orders`                                                              | customer | US-402                                                                                      |
| `GET`   | `/admin/orders`                                                           | staff    | Lọc theo trạng thái, Cờ (US-601)                                                            |
| `POST`  | `/admin/orders/:id/confirm` · `/start-packing` · `/hand-over` · `/cancel` | staff    | T6, T8, bàn giao (kích hoạt tạo Vận đơn), T7/T9/T14                                         |
| `POST`  | `/admin/orders/:id/flags/:flagId/resolve`                                 | staff    | Gỡ Cờ: ghi `resolved_at`, `resolved_by` (không xoá dòng)                                    |
| `GET`   | `/admin/orders/:id`                                                       | staff    | Chi tiết đơn; đơn COD có `previousReturnedToSenderCount` (BR-ORD-11, mục 5.5)               |
| `PATCH` | `/admin/orders/:id/contact`                                               | staff    | Đã có (Ticket 33). Sửa họ tên, SĐT, địa chỉ chi tiết trước Bàn giao (BR-ORD-10, mục 5.4)    |
| `POST`  | `/admin/orders/:id/restock`                                               | staff    | Đã có (Ticket 34). Xác nhận hàng của đơn Hoàn hàng hoặc T14 chưa rời Kho đã về Kho (US-607) |

## 5. Luồng

### 5.1. Luồng checkout

Hai bước theo BR-ORD-07 và [ADR 0013](../../adr/0013-checkout-must-match-confirmed-quote.md):

1. **Tính thử** — backend đọc giỏ, Giá áp dụng (BR-PRC-_), kiểm tra Số lượng bán được (không giữ), Voucher (BR-VCH-_), phí ship GHN theo cân nặng (BR-CAT-06, BR-SHP-*), hạn mức COD (BR-PAY-06), tổng > 0 (BR-ORD-09). Lưu `checkout_quotes` với `fingerprint` = hash chuẩn hoá của (dòng `variant_id`, số lượng, đơn giá, giảm theo dòng, mã Voucher + giảm, phí ship, phương thức, địa chỉ, tổng) và `expires_at`.
2. **Đặt đơn** — `POST /checkout/orders/COD { quoteId }` với `Idempotency-Key` (đặt đơn online: [Ticket 29](../../../supporting/plan/tasks/todo/29-online-payment/spec.md)). Hỏi lại Phí ship trước, vì giao dịch không chờ GHN; rồi trong **một transaction**:
   1. Khoá `checkout_quotes`: chưa hết hạn và thuộc đúng người đặt; rồi khoá giỏ `active` của người mua qua `CartService.checkOutOrderedItems` (`FOR UPDATE`, ADR 0009).
   2. Tính lại toàn bộ như bước 1 từ dữ liệu hiện tại; so `fingerprint`. **Khác bất kỳ điểm nào → rollback, `409 QUOTE_CHANGED`** kèm Tính thử mới để Người mua xác nhận — kể cả khi tổng không đổi.
   3. Tổng ≤ 0 → `422`, không tạo gì (BR-ORD-09).
   4. Gọi `pricing.recordUsage` (khoá Voucher, ghi `voucher_usages` — §6 của [04-data-flows](../04-data-flows.md)).
   5. Sinh `orders.order_number`; tạo `orders` + `order_items` bản chụp, phân bổ Voucher (§6 dưới).
   6. Giữ hàng (online, T1) hoặc trừ Tồn kho → Hàng chờ xuất (COD, T2), khoá Biến thể theo `variant_id` tăng dần; thiếu → rollback, `409 OUT_OF_STOCK` + danh sách (BR-INV-06).
   7. Gọi `payments.createPending` (online) / `payments.createCodReceivable` (`cod_collections` `pending`).
   8. Dòng đã đặt rời giỏ; giỏ hết dòng thì `active → checked_out` (cùng lời gọi `checkOutOrderedItems` ở bước 1); ghi history + outbox (chưa ghi outbox; hạ tầng có từ Ticket 125).
   9. Commit; lưu response vào bản ghi idempotency.
3. Online: client gọi `payments` để lấy link VNPay/MoMo (hạn phút 10, không cấp mới từ phút 7 — BR-INV-05).

### 5.1a. Slice nguồn hiện tại (task 28)

- `POST /api/v1/checkout/quote` nhận các dòng Biến thể trực tiếp, địa chỉ hai cấp, thông tin liên hệ và tối đa một Voucher. Tính thử chưa đọc giỏ (Ticket 26, module `cart`): vẫn nhận `items` từ client. Đặt đơn trừ khỏi giỏ `active` của người mua đúng các dòng của Tính thử qua `CartService.checkOutOrderedItems` ([Ticket 55](../../../supporting/plan/tasks/done/55-checkout-transaction-hardening.md)); giỏ chỉ đóng khi hết dòng.
- Giá khuyến mãi đang hiệu lực, tồn kho bán được (`quantity` trừ tổng Giữ hàng `ACTIVE` còn hạn trong `inventory_reservations`, Ticket 88), Voucher, miễn phí ship sau giảm và hạn mức COD được tính ở backend. Phí ship hỏi GHN ở cả hai bước qua `FulfillmentService.quoteShippingFee` (Ticket 130); không có phí của GHN thì dùng Phí ship dự phòng, đánh dấu trên quote/đơn và gắn Cờ `shipping_fee_fallback` trong giao dịch đặt đơn (`details.shippingFee`). Phí hoặc dấu dự phòng khác Tính thử → 409.
- `POST /api/v1/checkout/orders/COD` khoá quote, Biến thể, tồn kho và Voucher; đối chiếu fingerprint trong 15 phút; trong một transaction tạo Order + snapshot dòng, trừ tồn và ghi `awaiting_dispatch_items`, ghi Voucher usage và lưu response idempotency. Chỉ phương thức COD được đặt trong slice này.
- Code nằm ở module `checkout` (kiến trúc chung, task 46): `CheckoutQuoteService` (Tính thử) và `PlaceCodOrderService` (đặt đơn trong `TransactionRunner.run()`) dùng chung `CheckoutCalculatorService`. Checkout chỉ ghi bảng của mình (`checkout_quotes`, `orders`, `order_items`); dữ liệu và thao tác của module khác đi qua `CatalogService.getPurchasableVariants`, `InventoryService.getAvailability` / `commitStockForOrder`, `VoucherService.evaluate` / `recordUsage` và port `IdempotencyStore`.
- `quote_id` nullable trong source để giữ tương thích với các Order legacy chưa có quote; mọi Order mới qua checkout có quote duy nhất. Tính thử kiểm mã tỉnh, mã phường theo danh mục hành chính qua `FulfillmentService.assertDeliveryArea`; bước đặt đơn dùng lại địa chỉ đã kiểm của Tính thử. Checkout chỉ cho Khách hàng đã đăng nhập (`@AuthorizeAccountType('CUSTOMER')`, [Ticket 105](../../../supporting/plan/tasks/done/105-remove-guest-checkout.md)); mọi Order mới gắn Tài khoản đặt đơn, còn Order lịch sử chưa gắn vẫn giữ `user_id = null`.

```mermaid
sequenceDiagram
    actor B as Người mua
    participant O as ordering
    participant C as cart
    participant CAT as catalog/pricing/fulfillment
    participant I as inventory
    participant P as payments
    participant DB as PostgreSQL

    B->>O: POST /checkout/quote
    O->>C: đọc giỏ
    O->>CAT: Giá áp dụng, Voucher, phí ship GHN
    O->>I: Số lượng bán được (không giữ)
    O->>DB: lưu checkout_quotes(fingerprint, expires_at)
    O-->>B: Tính thử
    B->>O: POST /checkout/orders/COD {quoteId} + Idempotency-Key
    O->>CAT: hỏi lại phí ship GHN
    O->>DB: BEGIN
    O->>C: khoá giỏ FOR UPDATE
    O->>CAT: tính lại
    alt fingerprint khác / checkout_quotes hết hạn
        O->>DB: ROLLBACK
        O-->>B: 409 QUOTE_CHANGED + Tính thử mới
    else khớp
        O->>CAT: pricing.recordUsage (voucher_usages)
        O->>DB: orders + order_items bản chụp
        O->>I: reserve (online) / decrement→awaiting (COD)
        alt thiếu hàng
            O->>DB: ROLLBACK
            O-->>B: 409 OUT_OF_STOCK
        else đủ
            O->>P: tạo Thanh toán
            O->>C: giỏ checked_out
            O->>DB: history, outbox, COMMIT
            O-->>B: 201 Order (PENDING_PAYMENT / PLACED)
        end
    end
```

### 5.2. Huỷ đơn

- Khách hàng là chủ đơn: T5 từ `PENDING_PAYMENT`, T7 từ `PLACED`/`CONFIRMED`; không cần lý do. Từ `PACKING` trở đi bị từ chối (T8).
- Staff: T7, T9, T14 với lý do bắt buộc; T14 còn cần Cờ `shipment_exception` còn mở và lựa chọn hàng ở đâu. T9 bị từ chối khi Vận đơn đang `creating`/`creation_unknown` (business/05 §4.5) — `ordering` hỏi `fulfillment.hasPendingCreation`.
- Chỉ huỷ cả đơn (BR-ORD-05).

### 5.3. Đơn hàng lịch sử chưa gắn Tài khoản

Đơn hàng cũ có `user_id IS NULL` được giữ nguyên và không có route tra cứu storefront hoặc liên kết tự động. Staff chỉ dùng mã đơn, số điện thoại cùng thông tin phù hợp để xác minh yêu cầu hỗ trợ theo CMP-05.9; ghi nhận từng đơn đã xác minh vào phạm vi yêu cầu. Không gán đơn vào Tài khoản và không gom hồ sơ chỉ theo số điện thoại.

### 5.4. Sửa thông tin giao hàng (BR-ORD-10)

Đã có ([Ticket 33](../../../supporting/plan/tasks/done/33-staff-order-operations.md)). `PATCH /admin/orders/:id/contact` với `{ contactName?, contactPhone?, shippingAddress? }` (ít nhất một trường; `orders` không có cột người nhận riêng); trường khác (tỉnh/thành, phường/xã, dòng, tiền, email) không có trong DTO nên bị từ chối 400. Use case `OrderContactService`, cho mọi phương thức thanh toán, trong một transaction:

1. Khoá dòng Order (`SELECT … FOR UPDATE`). Cho phép khi `status IN ('PLACED','CONFIRMED','PACKING')` và Vận đơn chưa ở `creating`, `creation_unknown` hay đã tạo: cùng điều kiện với T9 (`fulfillment.hasShipmentInProgress`, [business/05 §4.8](../../business/05-order-lifecycle.md)). Không thoả → `409 contact_not_editable` (trạng thái) hoặc `409 shipment_in_progress` (Vận đơn), không đổi gì.
2. Chuẩn hoá SĐT như lúc đặt; cập nhật các trường được gửi.
3. Ghi `audit_logs` (`action = order.contact-update`, `before`/`after` chỉ gồm trường đổi, `actor_user_id`). Giá trị gửi lên giống hiện tại thì không ghi gì.
4. Việc đổi số điện thoại liên hệ không thay đổi chủ Tài khoản và không mở quyền truy cập đơn cho người khác; yêu cầu hỗ trợ đối với hồ sơ lịch sử được xác minh riêng theo CMP-05.9.

Lượt dùng Voucher không đổi: `voucher_usages.phone` là số lúc đặt và là cột BR-VCH-07 đếm ([`pricing-promotions` repository](../../../../src/modules/voucher/data/prisma-voucher.repository.ts) lọc theo `phone` của lượt dùng). Sau Bàn giao, sửa địa chỉ làm ở phía GHN, ngoài hệ thống.

### 5.5. Lịch sử Hoàn hàng COD (BR-ORD-11)

Chi tiết đơn COD trên back-office có `previousReturnedToSenderCount`: số đơn **khác** có `status = 'RETURNED_TO_SENDER'` và `contact_phone` bằng SĐT liên hệ hiện tại của đơn này. Một câu `COUNT` dùng partial index `(contact_phone) WHERE status = 'RETURNED_TO_SENDER'` ([`../11-database.md` §4.6](../11-database.md#46-ordering)). Chỉ để Staff cân nhắc gọi xác nhận trước T6; MVP không tự chặn COD theo con số này.

## 6. Phân bổ Voucher

Thuật toán ở `business/04-business-rules.md` §5 ("Phân bổ Voucher về Dòng đơn hàng"). Cài đặt là một hàm thuần `allocateVoucher(lines, D) → d[]` dùng số nguyên, có unit test cho các ví dụ trong business và property test `0 <= d_i <= L_i`, `SUM(d_i) = D`. Kết quả lưu vào `order_items.voucher_discount`, không tính lại sau đó (ADR 0012).

## 7. Tình huống đặc biệt

| `business/05`                                 | Cài đặt                                                                                                                                                                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| §4.1 Tiền về cho đơn không còn chờ thanh toán | `checkout` xác nhận thanh toán (IPN/Đối soát) qua `PaymentService`, xem [payments.md](./payments.md) §1; xử lý theo [04-data-flows](../04-data-flows.md#3-cuộc-đua-thanh-toán--hết-hạn-giữ-hàng) §3; phát `ordering.unexpected-payment-received` |
| §4.2 Thông báo không theo thứ tự              | `ordering` chỉ áp dụng chuyển hợp lệ từ trạng thái hiện tại; trùng/đã qua → bỏ qua; tới sớm → `fulfillment` giữ lại và retry ([../04-data-flows.md](../04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự) mục 9.3); mâu thuẫn → log            |
| §4.3 Huỷ khi Đang giao                        | Bảng chuyển chỉ cho T14 từ `SHIPPING`                                                                                                                                                                                                            |
| §4.4 Đổi trả                                  | Không đổi `orders.status`; guard T13 hỏi `refunds-returns.hasOpen(orderId)` (đang mở = `recorded`/`received`, hoặc `accepted` còn Hoàn tiền `requested`)                                                                                         |
| §4.5 Huỷ khi Vận đơn đang tạo                 | Guard T9 (`409 shipment_creation_pending`); Vận đơn tạo xong cho đơn `CANCELLED` → `ordering` gắn Cờ `shipment_exception` và gọi `fulfillment.cancelShipment`                                                                                    |
| §4.6 Sai số tiền                              | `payments` không gọi T3; tạo Hoàn tiền + Cờ `amount_mismatch` trên đơn                                                                                                                                                                           |
| §4.7 Vận đơn gặp sự cố                        | Cờ `shipment_exception`; Staff gỡ cờ hoặc T14 (T14 tự gỡ cờ)                                                                                                                                                                                     |

## 8. Job

| Job                               | Tần suất | Hành vi                                                                                                                                     |
| --------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Huỷ đơn `PENDING_PAYMENT` quá hạn | Mỗi phút | Chọn đơn có Giữ hàng hết hạn, mỗi đơn T4 trong transaction riêng có khoá; tạm dừng khi hàng đợi IPN dồn ứ (§4.1)                            |
| `DELIVERED` → `COMPLETED`         | Mỗi giờ  | Đã có (Ticket 33, `checkout.complete-delivered-orders`). T13 cho đơn đủ 7×24h và không có Đổi trả mở (`refunds-returns.hasOpen`, Ticket 34) |
| Dọn Tính thử hết hạn              | Mỗi ngày | Xoá `checkout_quotes` hết hạn không gắn đơn                                                                                                 |

Lịch và cơ chế chạy job: [../04-data-flows.md](../04-data-flows.md).
