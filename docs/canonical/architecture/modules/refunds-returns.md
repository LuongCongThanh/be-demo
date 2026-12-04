# Module `refunds-returns`

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../../business/04-business-rules.md`](../../business/04-business-rules.md) §8–9, [`../../business/05-order-lifecycle.md`](../../business/05-order-lifecycle.md) §4.4. Quyết định: [ADR 0006](../../adr/0006-manual-refund-mvp-scope.md), [ADR 0012](../../adr/0012-order-line-snapshot-and-voucher-allocation.md), [ADR 0017](../../adr/0017-store-fault-returns-without-replacement-orders.md), [ADR 0018](../../adr/0018-cod-refund-without-stored-bank-account.md). Bảng: [`../11-database.md`](../11-database.md).

## 1. Trách nhiệm

- Sở hữu: yêu cầu Hoàn tiền và việc ghi nhận Hoàn tiền thủ công; yêu cầu Đổi trả và các dòng Đổi trả.
- Tính số tiền hoàn: toàn bộ (huỷ/Hoàn hàng), đúng số đã nhận (BR-PAY-04/05), hoặc lũy kế theo dòng khi Đổi trả (BR-RET-07).
- Đảm bảo một thao tác chỉ tạo một yêu cầu cho mỗi Thanh toán và tổng hoàn không vượt số thực nhận (BR-REF-06).
- Không sở hữu: Thanh toán (`payments`), trạng thái Đơn (`ordering` — Đổi trả **không** đổi `orders.status`), Tồn kho (`inventory` — chỉ gọi `restockReturned`).

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.8](../11-database.md#48-refunds-returns).

- `refunds` — yêu cầu Hoàn tiền gắn một nguồn tiền đã nhận
- `returns` — Đổi trả do Staff ghi nhận
- `return_items` — dòng hàng trong một lần Đổi trả

## 3. Interface public

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                                      | Gọi bởi                                                                                                                    | Ghi chú                                                                                                                                               |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `requestFullRefund(orderId, reason)` (`reason` = `order_cancelled`/`returned_to_sender`) | `ordering` (T7, T9, T12, T14)                                                                                              | Chỉ khi đơn online đã có Thanh toán captured; số tiền = Tổng tiền đơn (BR-REF-05)                                                                     |
| `requestRefund(paymentId, amount, reason, returnId?)`                                    | `payments` (BR-PAY-04/05, `reason` = `amount_mismatch`/`unexpected_payment`), chính module khi Đổi trả (`return_accepted`) | Đúng số tiền đã nhận                                                                                                                                  |
| `hasOpen(orderId)`                                                                       | `ordering` (guard T13)                                                                                                     | Đổi trả **đang mở** = `returns.status IN ('recorded','received')`, hoặc `accepted` mà còn `refunds` `requested` gắn `return_id` đó (business/05 §4.4) |

Ràng buộc tổng (BR-REF-06) kiểm tra trong transaction có khoá dòng `payments` (hoặc `cod_collections`): `SUM(refunds.amount WHERE status IN ('requested','refunded')) + amount <= amount_captured` (COD: `cod_collections.amount`); UK `(payment_id, reason, return_id)` (NULLS NOT DISTINCT) làm việc xử lý lại idempotent — insert trùng → coi như đã tạo ([`../04-data-consistency.md`](../04-data-consistency.md)).

## 4. API

| Method  | Path                                      | Actor | Ghi chú                                                                                                                                                                                                                                                                         |
| ------- | ----------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/admin/refunds?status=requested&reason=` | staff | Danh sách chờ xử lý, gồm yêu cầu tự tạo (US-608)                                                                                                                                                                                                                                |
| `POST`  | `/admin/refunds/:id/record`               | staff | Online: `{ gatewayRefundRef, refundedAt }`. COD: `{ bankTransferRef, receivingAccountLast4, refundedAt }` (4 chữ số; không nhận số tài khoản đầy đủ, ADR 0018, BR-REF-04). → `refunded`, ghi `recorded_by` (US-605, BR-REF-03)                                                  |
| `POST`  | `/admin/orders/:id/returns`               | staff | Ghi nhận Đổi trả: `{ reason, channel, items[{ orderItemId, quantity }] }` → `recorded`. `requested_at` = lúc server nhận request (BR-RET-01, không ghi lùi). Từ chối nếu quá 7×24h từ `delivered_at`, hoặc `reason = changed_mind` mà có dòng giảm > 50% (BR-RET-03, BR-RET-10) |
| `PATCH` | `/admin/returns/:id/reason`               | staff | `{ reason }` khi `recorded`/`received` (sau khi kiểm hàng ở bước nhận); đổi sang `changed_mind` bị từ chối (409) nếu có dòng giảm > 50%; ghi `audit_logs` `return.reason-update` giá trị cũ/mới (BR-RET-10)                                                                     |
| `POST`  | `/admin/returns/:id/receive`              | staff | `recorded` → `received`: xác nhận hàng gửi trả đã về Kho, ghi `received_by`, `received_at`. **Chưa** cộng Tồn kho (business/05 §4.4)                                                                                                                                            |
| `POST`  | `/admin/returns/:id/decide`               | staff | Chỉ từ `received`; theo từng dòng: `quantityAccepted`, `restock` (BR-RET-08) → `accepted`/`rejected`, ghi `decided_by`, `decided_at`                                                                                                                                            |
| `PATCH` | `/admin/returns/:id/notes`                | staff | Ghi chú gửi lại hàng (BR-RET-09), hoặc phí ship gửi trả cửa hàng đã hoàn ngoài hệ thống (BR-RET-06)                                                                                                                                                                             |

## 5. Luồng

### 5.1. Đổi trả

```mermaid
stateDiagram-v2
    [*] --> recorded: Staff ghi nhận (trong 7 ngày)
    recorded --> received: Hàng gửi trả về Kho (/receive)
    received --> rejected: Không dòng nào được chấp nhận
    received --> accepted: ≥ 1 sản phẩm được chấp nhận
    rejected --> [*]
    accepted --> [*]
```

`returns.status` = `recorded` → `received` → `accepted` | `rejected`. "Đã hoàn tiền" không phải trạng thái: suy ra từ `refunds.status = 'refunded'` gắn `return_id` (hoặc số hoàn = 0). `receive` chỉ đổi trạng thái (conditional update `WHERE status = 'recorded'`), không đụng Tồn kho. Khi `decide` (`WHERE status = 'received'`), trong một transaction khoá dòng Order:

1. Với mỗi dòng, `k` = tổng `quantity_accepted` của các `returns` `accepted` trước đó; `N = unit_price × quantity − voucher_discount`; số hoàn dòng = `F(k + n) − F(k)` với `F(x) = (N × x) // quantity` (BR-RET-07 "Làm tròn…"). Không hoàn Phí ship, không tính lại Voucher.
2. Gọi `inventory.restockReturned(returnId, …)` cho phần `restock = true` (movement `return_restock`, BR-INV-08); lưu `return_items.refund_amount`.
3. Tổng > 0 → `requestRefund` (`reason = return_accepted`) gắn `return_id`; tổng = 0 → không tạo Hoàn tiền 0đ, yêu cầu `accepted` coi như đã xong (không còn đang mở).
4. Ghi audit. Khi Hoàn tiền gắn với yêu cầu được `record` (`refunded`), yêu cầu không còn đang mở.

Lý do Đổi trả (BR-RET-10, ADR 0017):

| `reason`       | Áp chặn giảm > 50% (BR-RET-03) | Ai chịu phí ship gửi trả (BR-RET-06) |
| -------------- | ------------------------------ | ------------------------------------ |
| `defective`    | Không                          | Cửa hàng, hoàn ngoài hệ thống        |
| `wrong_item`   | Không                          | Cửa hàng, hoàn ngoài hệ thống        |
| `changed_mind` | Có                             | Người mua                            |

Phí ship gửi trả không bao giờ cộng vào số hoàn của BR-RET-07, nên giới hạn tổng hoàn (BR-REF-06) giữ nguyên. Không lưu cột "ai trả phí": suy ra từ `reason` ([`../11-database.md` §4.8](../11-database.md#48-refunds-returns)). Hàng lỗi phát hiện sau hạn 7 ngày là bảo hành, ngoài hệ thống.

"Đổi" size/màu = Đổi trả + Người mua tự đặt và trả tiền đơn mới, kể cả khi lỗi do cửa hàng; không có đơn thay thế 0đ ở MVP (BR-RET-05, ADR 0017).

### 5.2. Ghi nhận Hoàn tiền

Staff hoàn trên trang quản trị VNPay/MoMo, hoặc chuyển khoản ngân hàng cho đơn COD Đổi trả, rồi `record`. Đơn COD: Staff nhập mã giao dịch chuyển khoản và 4 số cuối tài khoản nhận; hệ thống không lưu số tài khoản đầy đủ, nên đối chiếu dựa vào sao kê ngân hàng của cửa hàng (BR-REF-04, ADR 0018). Đơn COD bị huỷ trước khi giao không phát sinh Hoàn tiền. Ghi nhận không cần Admin duyệt ở MVP; kiểm soát qua `audit_logs`. Phát `refunds.refund-recorded` → email "Hoàn tiền được ghi nhận" (BR-NTF-01).

## 6. Sự kiện

Phát: `refunds.refund-requested`, `refunds.refund-recorded`.

Lắng nghe: không — các nguồn tạo yêu cầu gọi đồng bộ trong transaction của chúng.

## 7. Job

Không có job riêng. Guard T13 của `ordering` đọc `hasOpen`.

## 8. Bao phủ nghiệp vụ

BR-REF-01..06 (BR-REF-04: hoàn COD bằng chuyển khoản, chỉ lưu mã giao dịch và 4 số cuối), BR-RET-01..10 (BR-RET-01 thời điểm Staff ghi nhận, BR-RET-03 theo lý do, BR-RET-05 không đơn thay thế, BR-RET-06 phí ship ngoài hệ thống, BR-RET-10 Lý do Đổi trả), BR-INV-08 (phần Đổi trả), BR-NTF-01 (Hoàn tiền), US-604 AC2, US-605 AC2, US-606, US-608; business/05 §4.4; ADR 0006, 0012, 0017, 0018.

## 9. Câu hỏi mở

- Có cần chặn ghi nhận Đổi trả khi đơn đang có Yêu cầu xoá dữ liệu `processing` không.
