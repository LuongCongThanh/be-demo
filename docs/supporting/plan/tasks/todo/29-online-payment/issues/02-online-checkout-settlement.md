# 02: Đặt đơn online, Giữ hàng và xác nhận qua IPN

Status: todo
Blocked by: 01, 88-inventory-reservation-rows

- Dùng bảng `inventory_reservations` và API Giữ hàng của [Ticket 88](../../../done/88-inventory-reservation-rows.md) (07/12/2026: chuyển sang Ticket 88, không tạo bảng riêng ở đây). Bảng `order_flags`, `refunds` (tối thiểu cho sai số tiền/tiền về ngoài dự kiến), `voucher_usages.released_at`.
- `POST /checkout/orders/ONLINE`: tạo Order `PENDING_PAYMENT`, lượt Voucher, Giữ hàng 15' trong một giao dịch, khoá theo thứ tự hiện có (sửa bug bán vượt tồn của #129).
- `POST /orders/:code/payments` (Idempotency-Key) và `GET /orders/:code/payments/latest`.
- Webhook `/webhooks/vnpay/ipn`, `/webhooks/momo/ipn`; bước xác nhận dùng chung với Đối soát: khoá Đơn → ghi Payment → chuyển Giữ hàng thành trừ tồn + Hàng chờ xuất → `PLACED`. Sai số tiền hoặc tiền về cho đơn không còn chờ: Cờ + yêu cầu Hoàn tiền, không đổi Đơn.
