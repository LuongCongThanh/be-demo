# Module `ordering`

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../../business/05-order-lifecycle.md`](../../business/05-order-lifecycle.md), [`../../business/04-business-rules.md`](../../business/04-business-rules.md) §5. Nhất quán dữ liệu: [`../04-data-consistency.md`](../04-data-consistency.md). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Sở hữu: Tính thử (`checkout_quotes`), Đơn hàng (`orders`), Dòng đơn hàng bản chụp (`order_items`), lịch sử trạng thái, Cờ cần xử lý trên đơn (`order_flags`).
- Không sở hữu nhưng điều phối: lượt dùng Voucher (`voucher_usages`, thuộc `pricing` — gọi `pricing.recordUsage`/`releaseUsage`), phiên truy cập đơn của Khách vãng lai (`guest_order_sessions`, thuộc `identity` — gọi `identity.issueGuestOrderSession`/`verifyGuestOrderSession`).
- Điều phối checkout: gọi `catalog` (giá áp dụng), `cart`, `inventory` (giữ/trừ), `pricing` (Voucher), `fulfillment` (phí GHN), `payments` (tạo Thanh toán) — **qua interface của module đó, trong cùng transaction DB** (`ordering` mở `TransactionRunner.run()` một lần; adapter của module chủ bảng tự nhập vào giao dịch đó, không truyền `tx`), không truy cập bảng của module khác trực tiếp ([../02-modules.md](../02-modules.md)).
- Không sở hữu: Thanh toán (`payments`), Hoàn tiền (`refunds-returns`), Vận đơn (`fulfillment`), Đổi trả (`refunds-returns`), Tồn kho (`inventory`). Các module đó báo kết quả về bằng lệnh chuyển trạng thái của `ordering`.

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.6](../11-database.md#46-ordering).

- `checkout_quotes` — bản Tính thử có hạn
- `orders` — Đơn hàng
- `order_items` — bản chụp dòng đơn lúc đặt
- `order_status_history` — lịch sử chuyển trạng thái Đơn
- `order_flags` — cờ cần Staff xử lý

`idempotency_keys` (chống tạo trùng khi retry) là hạ tầng dùng chung ([`../02-modules.md`](../02-modules.md) §2), `ordering` chỉ dùng với scope `checkout.place-order`.

Phiên 30 phút của Khách vãng lai (`guest_order_sessions`) thuộc `identity`; `ordering` tạo qua interface của `identity`.

## 3. State machine

Trạng thái và chuyển T1–T14 theo [`05-order-lifecycle.md`](../../business/05-order-lifecycle.md) §1–3. Cài đặt:

- Một bảng chuyển trạng thái khai báo duy nhất trong code: `(from, to, transitionId, allowedActors, guard)`. **Mọi cặp không có trong bảng bị từ chối** (`409 INVALID_TRANSITION`).
- Mỗi chuyển chạy trong một transaction: khoá dòng Order `FOR UPDATE` → kiểm tra `status` hiện tại và guard → `UPDATE orders SET status=:to WHERE id=:id AND status=:from` → tác động kèm theo (Tồn kho, Voucher, Hoàn tiền, khoản thu COD) → ghi history + outbox event `ordering.<transition>`.
- Actor: `customer`/`guest` (T5, T7 trước `PACKING`), `staff` (T6–T9, T14; lý do bắt buộc với T7-bởi-Staff, T9, T14), `system` (T3, T4, T10–T13).
- Trạng thái cuối `COMPLETED`, `CANCELLED`, `RETURNED_TO_SENDER` không có chuyển ra.

| T      | Tác động kèm theo (module được gọi)                                                                                                                             |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1     | `inventory.reserve`, `pricing.recordUsage`, `payments.createPending`                                                                                            |
| T2     | `inventory.decrementToAwaitingDispatch`, `pricing.recordUsage`, `payments.createCodReceivable`; event email                                                     |
| T3     | `inventory.consumeReservation`; event email                                                                                                                     |
| T4, T5 | `inventory.releaseReservation`, `pricing.releaseUsage`; không email (BR-NTF-01)                                                                                 |
| T7, T9 | `inventory.returnAwaitingDispatch`, `pricing.releaseUsage`, `refunds-returns.requestFullRefund` nếu online đã trả / `payments.cancelCodReceivable`; event email |
| T10    | `inventory.clearAwaitingDispatch`; lưu mã Vận đơn; event email                                                                                                  |
| T11    | ghi `delivered_at`; COD: `payments.markCodCollected`; event email                                                                                               |
| T12    | đánh dấu cần nhận lại hàng; `refunds-returns.requestFullRefund` / `payments.cancelCodReceivable`                                                                |
| T13    | guard: `delivered_at + 7×24h <= now` và không có Đổi trả đang mở (`refunds-returns.hasOpen`); chốt Doanh thu (BR-REV-01)                                        |
| T14    | như T12 nhưng **không** trả lượt Voucher (BR-VCH-08); Staff chọn "chưa rời Kho" hay "mất/hư"                                                                    |

## 4. API

Prefix `/api/v1` ([ADR 0002](../../adr/0002-uri-versioned-api-contract.md)). Chi tiết quy ước ở [../03-api.md](../03-api.md).

Hiện chỉ có hai route `POST /checkout/quote` và `POST /checkout/orders/COD` (`checkout/storefront/controllers/checkout.controller.ts`). Các route còn lại chưa triển khai: tra cứu và xem đơn ([Ticket 30](../../../supporting/plan/tasks/todo/30-buyer-order-access/spec.md)), huỷ ([Ticket 31](../../../supporting/plan/tasks/todo/31-buyer-cancellation/spec.md)), back-office ([Ticket 33](../../../supporting/plan/tasks/todo/33-staff-order-operations/spec.md), [Ticket 53](../../../supporting/plan/tasks/todo/53-staff-cod-order-operations/spec.md)).

| Method  | Path                                                                      | Actor                  | Ghi chú                                                                                                               |
| ------- | ------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `POST`  | `/checkout/quote`                                                         | guest, customer        | Tạo Tính thử có hạn từ các dòng hàng + địa chỉ + Voucher; không giữ hàng                                              |
| `POST`  | `/checkout/orders/COD`                                                    | guest, customer        | Đặt đơn COD từ `quoteId`; bắt buộc `Idempotency-Key`                                                                  |
| `GET`   | `/orders/:code`                                                           | owner / guest có phiên |                                                                                                                       |
| `POST`  | `/orders/lookup`                                                          | guest                  | Mã đơn + SĐT → phiên 30 phút (`guest_order_sessions`, `origin = lookup`, qua `identity`); rate-limit theo IP (US-401) |
| `POST`  | `/orders/:code/cancel`                                                    | owner / guest có phiên | T5, T7                                                                                                                |
| `GET`   | `/me/orders`                                                              | customer               | US-402                                                                                                                |
| `GET`   | `/admin/orders`                                                           | staff                  | Lọc theo trạng thái, Cờ (US-601)                                                                                      |
| `POST`  | `/admin/orders/:id/confirm` · `/start-packing` · `/hand-over` · `/cancel` | staff                  | T6, T8, bàn giao (kích hoạt tạo Vận đơn), T7/T9/T14                                                                   |
| `POST`  | `/admin/orders/:id/flags/:flagId/resolve`                                 | staff                  | Gỡ Cờ: ghi `resolved_at`, `resolved_by` (không xoá dòng)                                                              |
| `GET`   | `/admin/orders/:id`                                                       | staff                  | Chi tiết đơn; đơn COD có `previousReturnedToSenderCount` (BR-ORD-11, mục 5.5)                                         |
| `PATCH` | `/admin/orders/:id/contact`                                               | staff                  | Sửa họ tên, SĐT, địa chỉ chi tiết trước Bàn giao (BR-ORD-10, mục 5.4)                                                 |

## 5. Luồng

### 5.1. Luồng checkout

Hai bước theo BR-ORD-07 và [ADR 0013](../../adr/0013-checkout-must-match-confirmed-quote.md):

1. **Tính thử** — backend đọc giỏ, Giá áp dụng (BR-PRC-_), kiểm tra Số lượng bán được (không giữ), Voucher (BR-VCH-_), phí ship GHN theo cân nặng (BR-CAT-06, BR-SHP-*), hạn mức COD (BR-PAY-06), tổng > 0 (BR-ORD-09). Lưu `checkout_quotes` với `fingerprint` = hash chuẩn hoá của (dòng `variant_id`, số lượng, đơn giá, giảm theo dòng, mã Voucher + giảm, phí ship, phương thức, địa chỉ, tổng) và `expires_at`.
2. **Đặt đơn** — `POST /checkout/orders/COD { quoteId }` với `Idempotency-Key` (đặt đơn online: [Ticket 29](../../../supporting/plan/tasks/todo/29-online-payment/spec.md)). Trong **một transaction**:
   1. Khoá giỏ qua `cart.lockActiveCart` (`FOR UPDATE`, `status='active'`, ADR 0009); `checkout_quotes` chưa hết hạn và thuộc đúng giỏ/người. Hiện tại: chỉ khoá dòng `checkout_quotes` và kiểm người đặt; chưa khoá giỏ ([Ticket 87](../../../supporting/plan/tasks/todo/87-checkout-locks-and-closes-cart/spec.md)).
   2. Tính lại toàn bộ như bước 1 từ dữ liệu hiện tại; so `fingerprint`. **Khác bất kỳ điểm nào → rollback, `409 QUOTE_CHANGED`** kèm Tính thử mới để Người mua xác nhận — kể cả khi tổng không đổi.
   3. Tổng ≤ 0 → `422`, không tạo gì (BR-ORD-09).
   4. Gọi `pricing.recordUsage` (khoá Voucher, ghi `voucher_usages` — §6 của [04](../04-data-consistency.md)).
   5. Sinh `orders.order_number`; tạo `orders` + `order_items` bản chụp, phân bổ Voucher (§6 dưới).
   6. Giữ hàng (online, T1) hoặc trừ Tồn kho → Hàng chờ xuất (COD, T2), khoá Biến thể theo `variant_id` tăng dần; thiếu → rollback, `409 OUT_OF_STOCK` + danh sách (BR-INV-06).
   7. Gọi `payments.createPending` (online) / `payments.createCodReceivable` (`cod_collections` `pending`).
   8. Giỏ `active → checked_out` qua `cart.markCheckedOut` (chưa triển khai: [Ticket 87](../../../supporting/plan/tasks/todo/87-checkout-locks-and-closes-cart/spec.md)); ghi history + outbox; với guest gọi `identity.issueGuestOrderSession(orderId)` → `guest_order_sessions` 30 phút (`origin = checkout`).
   9. Commit; lưu response vào bản ghi idempotency.
3. Online: client gọi `payments` để lấy link VNPay/MoMo (hạn phút 10, không cấp mới từ phút 7 — BR-INV-05).

### 5.1a. Slice nguồn hiện tại (task 28)

- `POST /api/v1/checkout/quote` nhận các dòng Biến thể trực tiếp, địa chỉ hai cấp, thông tin liên hệ và tối đa một Voucher. Giỏ hàng server-side đã có (Ticket 26, module `cart`), nhưng checkout chưa đọc giỏ: Tính thử vẫn nhận `items` từ client và `CheckoutModule` không import `CartModule`. Nối giỏ vào checkout: [Ticket 87](../../../supporting/plan/tasks/todo/87-checkout-locks-and-closes-cart/spec.md).
- Giá khuyến mãi đang hiệu lực, tồn kho bán được (`quantity - reserved_quantity`), Voucher, miễn phí ship sau giảm và hạn mức COD được tính ở backend. GHN chưa tích hợp trong source; hiện dùng Phí ship dự phòng 30.000đ và đánh dấu trên quote/đơn.
- `POST /api/v1/checkout/orders/COD` khoá quote, Biến thể, tồn kho và Voucher; đối chiếu fingerprint trong 15 phút; trong một transaction tạo Order + snapshot dòng, trừ tồn và ghi `awaiting_dispatch_items`, ghi Voucher usage và lưu response idempotency. Chỉ phương thức COD được đặt trong slice này.
- Code nằm ở module `checkout` (kiến trúc chung, task 46): `CheckoutQuoteService` (Tính thử) và `PlaceCodOrderService` (đặt đơn trong `TransactionRunner.run()`) dùng chung `CheckoutCalculatorService`. Checkout chỉ ghi bảng của mình (`checkout_quotes`, `orders`, `order_items`); dữ liệu và thao tác của module khác đi qua `CatalogService.getPurchasableVariants`, `InventoryService.getAvailability` / `commitStockForOrder`, `VoucherService.evaluate` / `recordUsage` và port `IdempotencyStore`.
- `quote_id` nullable trong source để giữ tương thích với các Order legacy chưa có quote; mọi Order mới qua checkout có quote duy nhất. Xác thực địa chỉ theo danh mục hành chính và gắn đơn Guest theo email sẽ được nối khi các module fulfillment/customer tương ứng được triển khai.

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

- Người mua (customer hoặc guest có phiên): T5 từ `PENDING_PAYMENT`, T7 từ `PLACED`/`CONFIRMED`; không cần lý do. Từ `PACKING` trở đi bị từ chối (T8).
- Staff: T7, T9, T14 với lý do bắt buộc. T9 bị từ chối khi Vận đơn đang `creating`/`creation_unknown` (business/05 §4.5) — `ordering` hỏi `fulfillment.hasPendingCreation`.
- Chỉ huỷ cả đơn (BR-ORD-05).

### 5.3. Truy cập của Khách vãng lai

- Sau khi đặt: phiên 30 phút do `identity` tạo (`guest_order_sessions`, token ngắn hạn gắn `order_id`, chỉ lưu hash) trả về cho client.
- Tra cứu: `orders.order_number` + SĐT chuẩn hoá khớp → `identity.issueGuestOrderSession` tạo phiên mới 30 phút; sai → luôn `404` chung, đếm sai theo IP (US-401).
- Gắn đơn vào Tài khoản (BR-ORD-08): khi email được xác thực (kể cả Google), một handler của event `identity.email-verified` gán `user_id` cho các đơn có email trùng (không phân biệt hoa thường) và `user_id IS NULL`; lúc đặt đơn, nếu email đã thuộc Tài khoản xác thực thì gán ngay. Không bao giờ gán theo SĐT.

### 5.4. Sửa thông tin giao hàng (BR-ORD-10)

`PATCH /admin/orders/:id/contact` với `{ contactName?, contactPhone?, shippingRecipient?, shippingPhone?, shippingStreet? }`; trường khác (tỉnh/thành, phường/xã, dòng, tiền) không có trong DTO nên bị từ chối 400. Use case `UpdateOrderContactService`, trong một transaction:

1. Khoá dòng Order (`SELECT … FOR UPDATE`). Cho phép khi `status IN ('PLACED','CONFIRMED','PACKING')` và Vận đơn chưa ở `creating`, `creation_unknown` hay đã tạo: cùng điều kiện với T9 (`fulfillment.hasShipmentInProgress`, [business/05 §4.8](../../business/05-order-lifecycle.md)). Không thoả → 409, không đổi gì.
2. Chuẩn hoá SĐT như lúc đặt; cập nhật các trường được gửi.
3. Ghi `audit_logs` (`action = order.contact-update`, `before`/`after` chỉ gồm trường đổi, `actor_user_id`).
4. SĐT liên hệ đổi: thu hồi các `guest_order_sessions` `origin = lookup` của đơn qua `identity`, để số cũ hết tác dụng ngay; tra cứu sau đó (`POST /orders/lookup`) so với `orders.contact_phone` hiện tại.

Lượt dùng Voucher không đổi: `voucher_usages.phone` là số lúc đặt và là cột BR-VCH-07 đếm ([`pricing-promotions` repository](../../../../src/modules/voucher/infrastructure/prisma-voucher.repository.ts) lọc theo `phone` của lượt dùng). Sau Bàn giao, sửa địa chỉ làm ở phía GHN, ngoài hệ thống.

### 5.5. Lịch sử Hoàn hàng COD (BR-ORD-11)

Chi tiết đơn COD trên back-office có `previousReturnedToSenderCount`: số đơn **khác** có `status = 'RETURNED_TO_SENDER'` và `contact_phone` bằng SĐT liên hệ hiện tại của đơn này. Một câu `COUNT` dùng partial index `(contact_phone) WHERE status = 'RETURNED_TO_SENDER'` ([`../11-database.md` §4.6](../11-database.md#46-ordering)). Chỉ để Staff cân nhắc gọi xác nhận trước T6; MVP không tự chặn COD theo con số này.

## 6. Phân bổ Voucher

Thuật toán ở `business/04-business-rules.md` §5 ("Phân bổ Voucher về Dòng đơn hàng"). Cài đặt là một hàm thuần `allocateVoucher(lines, D) → d[]` dùng số nguyên, có unit test cho các ví dụ trong business và property test `0 <= d_i <= L_i`, `SUM(d_i) = D`. Kết quả lưu vào `order_items.voucher_discount`, không tính lại sau đó (ADR 0012).

## 7. Tình huống đặc biệt

| `business/05`                                 | Cài đặt                                                                                                                                                                                                              |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §4.1 Tiền về cho đơn không còn chờ thanh toán | `checkout` xác nhận thanh toán (IPN/Đối soát) qua `PaymentService`, xem [payments.md](./payments.md) §1; xử lý theo [04-data-consistency](../04-data-consistency.md) §3; phát `ordering.unexpected-payment-received` |
| §4.2 Thông báo không theo thứ tự              | `ordering` chỉ áp dụng chuyển hợp lệ từ trạng thái hiện tại; trùng/đã qua → bỏ qua; tới sớm → `fulfillment` giữ lại và retry ([../07-async-events-jobs.md](../07-async-events-jobs.md) mục 1.3); mâu thuẫn → log     |
| §4.3 Huỷ khi Đang giao                        | Bảng chuyển chỉ cho T14 từ `SHIPPING`                                                                                                                                                                                |
| §4.4 Đổi trả                                  | Không đổi `orders.status`; guard T13 hỏi `refunds-returns.hasOpen(orderId)` (đang mở = `recorded`/`received`, hoặc `accepted` còn Hoàn tiền `requested`)                                                             |
| §4.5 Huỷ khi Vận đơn đang tạo                 | Guard T9; Vận đơn tạo xong cho đơn `CANCELLED` → `fulfillment` tự huỷ Vận đơn + Cờ                                                                                                                                   |
| §4.6 Sai số tiền                              | `payments` không gọi T3; tạo Hoàn tiền + Cờ `amount_mismatch` trên đơn                                                                                                                                               |
| §4.7 Vận đơn gặp sự cố                        | Cờ `shipment_exception`; Staff gỡ cờ hoặc T14                                                                                                                                                                        |

## 8. Job

| Job                               | Tần suất | Hành vi                                                                                                          |
| --------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| Huỷ đơn `PENDING_PAYMENT` quá hạn | Mỗi phút | Chọn đơn có Giữ hàng hết hạn, mỗi đơn T4 trong transaction riêng có khoá; tạm dừng khi hàng đợi IPN dồn ứ (§4.1) |
| `DELIVERED` → `COMPLETED`         | Mỗi giờ  | T13 cho đơn đủ 7×24h và không có Đổi trả mở                                                                      |
| Dọn Tính thử hết hạn              | Mỗi ngày | Xoá `checkout_quotes` hết hạn không gắn đơn (`guest_order_sessions` do job của `identity` dọn)                   |

Lịch và cơ chế chạy job: [../07-async-events-jobs.md](../07-async-events-jobs.md).
