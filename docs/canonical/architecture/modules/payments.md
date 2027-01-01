# Module `payments`

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../../business/04-business-rules.md`](../../business/04-business-rules.md) §7, [`../../business/05-order-lifecycle.md`](../../business/05-order-lifecycle.md) §4.1, §4.6. Quyết định: [ADR 0004](../../adr/0004-payment-gateways-vnpay-momo-cod.md), [ADR 0006](../../adr/0006-manual-refund-mvp-scope.md). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Sở hữu: Thanh toán online (mỗi lần thử một bản ghi), thông báo thô từ Cổng (IPN, kết quả Đối soát), khoản thu COD.
- Adapter `PaymentGateway` cho VNPay và MoMo; tạo link thanh toán; xác minh chữ ký; Đối soát.
- Quyết định một thông báo có phải **bằng chứng đã thu tiền** (chỉ khi Cổng báo đã thu — `captured`) và số tiền có khớp không (BR-PAY-04).
- Không sở hữu: trạng thái Đơn (`ordering`), Hoàn tiền (`refunds-returns`).
- **Ai điều phối (chốt 2026-11-29, task 29):** module code `checkout` (phần `ordering` đã có) điều phối thanh toán online; chỉ có chiều `checkout → payment`, `payment` không gọi module nghiệp vụ nào. Endpoint tạo link, webhook IPN, bước xác nhận thanh toán (dùng chung cho IPN và Đối soát) và job hết hạn nằm trong `checkout`; trong một `TransactionRunner.run()` checkout khoá Đơn, gọi `PaymentService` để ghi kết quả lần thử, gọi `InventoryService` để chuyển Giữ hàng, rồi đổi trạng thái Đơn. Lý do: phụ thuộc một chiều kiểu NestJS thường, không cần port gọi ngược hay `forwardRef`. Mô tả cũ "`payments` gọi `ordering.onPaymentSucceeded`" thay bằng cách này.
- Code: `src/modules/payment/` (adapter VNPay/MoMo ở `data/gateways/`, port `PaymentGatewayClient` ở `services/contracts/`).

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.7](../11-database.md#47-payments).

- `payments` — mỗi lần thử thanh toán online
- `payment_notifications` — inbox thô IPN/Đối soát của Cổng
- `cod_collections` — khoản thu COD của đơn

## 3. Interface public

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

Đã có trong code (`PaymentService`, task 29 phần A):

| Hàm                                           | Ghi chú                                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `startAttempt(order, gateway)`                | Ghi lần thử `pending`, hạn link = `placed_at` + 10'; từ phút 7 ném 409. Không gọi Cổng                        |
| `issueLink(paymentId, orderNumber, clientIp)` | Gọi Cổng tạo link (ngoài giao dịch); retry trả lại link đã lưu, cùng `gateway_txn_ref`                        |
| `receiveNotification(gateway, payload)`       | Xác minh chữ ký (sai → 400, không ghi), ghi `payment_notifications` theo UK `(gateway, dedup_key)`, báo trùng |

Khoản thu COD ([Ticket 126](../../../supporting/plan/tasks/done/126-cod-receivables.md)), trong giao dịch của caller:

- `createCodReceivable({ id, total })`: ghi `cod_collections` `PENDING`, số tiền = Tổng tiền đơn. `ordering` gọi ở T2.
- `cancelCodReceivable(orderId)`: `PENDING` → `CANCELLED`. `ordering` gọi ở T7, T9 với đơn COD; worker `checkout` gọi ở T12 với đơn COD ([Ticket 128](../../../supporting/plan/tasks/done/128-ghn-status-reconciliation.md)).
- `markCodCollected(orderId)`: `PENDING` → `COLLECTED`, `collected_at` lấy từ Clock. Worker `checkout` gọi ở T11 với đơn COD, cùng giao dịch chuyển đơn ([Ticket 128](../../../supporting/plan/tasks/done/128-ghn-status-reconciliation.md)).

Hai hàm đổi trạng thái trả `true` khi đổi, `false` khi khoản đã ở trạng thái đích; trạng thái cuối còn lại ném `ConflictError` (409); đơn không có khoản thu ném lỗi để giao dịch của caller rollback.

Bảng dưới là thiết kế ban đầu.

| Hàm                                                          | Gọi bởi                             | Ghi chú                                                                                                                                               |
| ------------------------------------------------------------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPending(order)`                                       | `ordering` (T1)                     | Ghi nhận đơn online chờ thanh toán; chưa tạo link                                                                                                     |
| `createCodReceivable(order)`                                 | `ordering` (T2)                     | Đã có, xem trên                                                                                                                                       |
| `markCodCollected(orderId)` / `cancelCodReceivable(orderId)` | `ordering` (T11 / T7, T9, T12, T14) | Đã có; T7, T9, T11, T12, T14 đã gọi                                                                                                                   |
| `lockOrderReceipt(orderId)`                                  | `refunds-returns` (Ticket 34)       | Đã có. Khoá và trả khoản tiền đã nhận của đơn: Khoản thu COD `COLLECTED`, hoặc Thanh toán `SUCCEEDED` sớm nhất; `null` khi chưa nhận tiền (BR-REF-01) |
| `lockPaymentReceipt(paymentId)`                              | `refunds-returns` (Ticket 34)       | Đã có. Khoá và trả số tiền một Thanh toán đã thu, ở mọi trạng thái (BR-PAY-04, BR-PAY-05)                                                             |
| `describePayments(paymentIds)`                               | `refunds-returns` (Ticket 34)       | Đã có. Cổng và mã giao dịch gốc, để Staff hoàn đúng khoản                                                                                             |

## 4. API

Prefix `/api/v1`, quy ước ở [`../03-api.md`](../03-api.md).

| Method | Path                            | Actor | Ghi chú                                                                                                                                                                                                         |
| ------ | ------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/orders/:code/payments`        | owner | Body `{ gateway }`. Tạo `payments` (`status = pending`, `gateway_txn_ref`, `payment_url_expires_at`) + link. Từ chối nếu đơn không `PENDING_PAYMENT` hoặc đã qua phút 7 (BR-INV-05). Bắt buộc `Idempotency-Key` |
| `GET`  | `/orders/:code/payments/latest` | owner | Trang Return URL hỏi trạng thái; chỉ đọc, không xác nhận (BR-PAY-02)                                                                                                                                            |
| `POST` | `/webhooks/vnpay/ipn`           | VNPay | Xác minh chữ ký, lưu inbox, trả đúng định dạng VNPay                                                                                                                                                            |
| `POST` | `/webhooks/momo/ipn`            | MoMo  | Như trên                                                                                                                                                                                                        |
| `GET`  | `/admin/payments?orderId=`      | staff | Lịch sử thử thanh toán của đơn                                                                                                                                                                                  |

## 5. Luồng

### 5.1. Trả tiền online

```mermaid
sequenceDiagram
    actor B as Người mua
    participant P as payments
    participant G as VNPay/MoMo
    participant W as worker
    participant O as ordering
    participant R as refunds-returns

    B->>P: POST /orders/:code/payments {gateway}
    P->>P: kiểm tra PENDING_PAYMENT, now < placed_at + 7'
    P->>G: createPaymentLink(expiresAt = placed_at + 10')
    P-->>B: url
    B->>G: trả tiền
    G->>P: IPN (ký)
    P->>P: verify, lưu payment_notifications (UK gateway, dedup_key)
    P-->>G: 2xx
    W->>P: xử lý notification
    alt không captured
        P->>P: payments failed/giữ pending, không tạo nghĩa vụ hoàn (BR-PAY-04)
    else captured, số tiền khác tổng
        O->>R: requestPaymentRefund(reason=amount_mismatch) + Cờ amount_mismatch
    else captured, khớp
        P->>O: onPaymentSucceeded(paymentId)
        alt đơn còn PENDING_PAYMENT (hoặc quá hạn nhưng còn hàng)
            O->>O: T3
        else đơn đã huỷ / đã PLACED bởi lần trả khác
            O->>R: requestPaymentRefund(reason=unexpected_payment) + Cờ unexpected_payment (BR-PAY-05)
        end
    end
```

Toàn bộ bước "xử lý notification" chạy trong một transaction có khoá dòng Order ([`../04-data-flows.md`](../04-data-flows.md)). Thông báo lặp của chính khoản đã đưa đơn vào `PLACED` bị bỏ qua (business/05 §4.1).

### 5.2. Đối soát

Job mỗi 5 phút gọi `gateway.query(gateway_txn_ref)` cho `payments` `pending` đã có link, kể cả sau khi link hết hạn (tới khi Cổng trả kết quả cuối). Kết quả ghi thành `payment_notifications` (cùng UK `(gateway, dedup_key)` nên trùng với IPN đã nhận thì bỏ qua) và đi cùng đường xử lý §5.1; khi đưa `payments` sang `succeeded` thì ghi `confirmed_via = reconciliation` (IPN: `ipn`), `gateway_txn_id`, `amount_captured`, `succeeded_at`.

## 6. Sự kiện

Phát (qua outbox, [`../04-data-flows.md`](../04-data-flows.md#10-transactional-outbox-và-danh-mục-sự-kiện) §10): `payments.amount-mismatch`. `ordering.order-paid` và `ordering.unexpected-payment-received` do `ordering` phát trong cùng transaction.

Lắng nghe: không có — mọi thay đổi đến từ IPN/Đối soát hoặc lời gọi đồng bộ của `ordering`.

## 7. Job

| Job                                                             | Tần suất            |
| --------------------------------------------------------------- | ------------------- |
| Đối soát Thanh toán treo                                        | Mỗi 5 phút          |
| Xử lý `payment_notifications` tồn đọng (`processed_at IS NULL`) | Liên tục (consumer) |

Khi inbox dồn ứ, `payments` báo cờ "backlog" để job huỷ đơn hết hạn của `ordering` tạm dừng ([`../04-data-flows.md`](../04-data-flows.md#92-áp-dụng-vào-đơn-hàng) §9.2).

## 8. Bao phủ nghiệp vụ

BR-PAY-01..06, BR-SHP-07, BR-INV-05 (phút 7/10), US-305, US-306, US-608 (phần tạo yêu cầu), business/05 §4.1, §4.6; ADR 0004, 0006.

## 9. Câu hỏi mở

- Định dạng và danh sách trạng thái giao dịch thực tế của VNPay/MoMo (pending/authorized/captured) — chốt khi nghiệm thu sandbox.
- Hạn link: VNPay nhận mốc tuyệt đối `vnp_ExpireDate`; MoMo nhận `orderExpireTime` (phút, tính lại lúc tạo link). Tên và đơn vị trường MoMo theo tài liệu v3, cần đối chiếu khi nghiệm thu sandbox.

## 10. Adapter Cổng thanh toán

### 10.1. Interface adapter

VNPay và MoMo nằm sau `PaymentGateway`; domain không import SDK nhà cung cấp. Đây là interface thiết kế, không phải cam kết mọi hàm đã có trong code:

```ts
interface PaymentGateway {
  createPaymentLink(input: { paymentId; amount; orderCode; expiresAt; returnUrl; locale }): Promise<{ url; providerRef }>;
  verifyCallback(raw: RawCallback): VerifiedCallback; // ném lỗi nếu sai chữ ký
  query(providerRef: string): Promise<GatewayStatus>; // cho Đối soát
}
```

### 10.2. Thời hạn và xác nhận tiền

Mỗi lần thử tạo một bản ghi `payments` mới; khi đơn còn chờ thanh toán, Khách hàng được thử bằng Cổng khác (BR-PAY-01). Số tiền là số nguyên VND. Link hết hạn ở phút 10, từ phút 7 không tạo link mới; truyền `expiresAt` tuyệt đối tính từ lúc đặt đơn, Giữ hàng hết hạn ở phút 15 để chừa 5 phút nhận IPN (BR-INV-05, ADR 0003).

Chỉ IPN đã xác minh chữ ký hoặc Đối soát xác nhận tiền; Return URL chỉ hiển thị trạng thái. Kiểm tra `captured`, số tiền, thông báo trùng và tiền về cho đơn không còn chờ theo §5.1; Đối soát dùng cùng đường xử lý (§5.2). Endpoint IPN trả đúng định dạng từng Cổng để ngừng gửi lại. Cuộc đua và khoá Order theo [luồng dữ liệu §3](../04-data-flows.md#3-cuộc-đua-thanh-toán--hết-hạn-giữ-hàng).

### 10.3. COD và Hoàn tiền

COD không qua Cổng: đặt đơn tạo khoản chờ thu; GHN báo giao thành công thì ghi đã thu (T11). Hạn mức mặc định 10.000.000đ, Admin cấu hình (BR-PAY-06). Đối chiếu tiền GHN chuyển về ngoài MVP (BR-REF-04).

MVP không gọi API hoàn tiền: Quản lý shop hoàn trên trang quản trị của Cổng rồi ghi mã giao dịch hoàn (BR-REF-03). `refund()` chỉ là hướng mở rộng Giai đoạn 2; nghĩa vụ và giới hạn Hoàn tiền theo [refunds-returns](refunds-returns.md).
