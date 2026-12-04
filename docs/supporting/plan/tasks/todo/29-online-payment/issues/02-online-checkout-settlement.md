# 02: Đặt đơn online, Giữ hàng và xác nhận qua IPN

Status: todo
Blocked by: 01

- Bảng `inventory_reservations`, `order_flags`, `refunds` (tối thiểu cho sai số tiền/tiền về ngoài dự kiến), `voucher_usages.released_at`.
- `POST /checkout/orders/ONLINE`: tạo Order `PENDING_PAYMENT`, lượt Voucher, Giữ hàng 15' trong một giao dịch, khoá theo thứ tự hiện có (sửa bug bán vượt tồn của #129).
- `POST /orders/:code/payments` (Idempotency-Key) và `GET /orders/:code/payments/latest`.
- Webhook `/webhooks/vnpay/ipn`, `/webhooks/momo/ipn`; bước xác nhận dùng chung với Đối soát: khoá Đơn → ghi Payment → chuyển Giữ hàng thành trừ tồn + Hàng chờ xuất → `PLACED`. Sai số tiền hoặc tiền về cho đơn không còn chờ: Cờ + yêu cầu Hoàn tiền, không đổi Đơn.
