# 02: Đặt đơn online, Giữ hàng và xác nhận qua IPN

Status: todo
Blocked by: 01, 88-inventory-reservation-rows, 35-order-notifications

- Dùng bảng `inventory_reservations` và API Giữ hàng của [Ticket 88](../../../done/88-inventory-reservation-rows.md) (07/12/2026: chuyển sang Ticket 88, không tạo bảng riêng ở đây). Dùng bảng `order_flags` của [Ticket 32](../../../done/32-ghn-fulfillment.md) và `refunds` của [Ticket 34](../../../done/34-returns-refunds.md) (23/12/2026: chuỗi COD làm trước nên hai bảng đã có; không tạo bản tối thiểu ở đây); thêm `voucher_usages.released_at` nếu chưa có.
- `POST /checkout/orders/ONLINE`: tạo Order `PENDING_PAYMENT`, lượt Voucher, Giữ hàng 15' trong một giao dịch, khoá theo thứ tự hiện có (sửa bug bán vượt tồn của #129).
- `POST /orders/:code/payments` (Idempotency-Key) và `GET /orders/:code/payments/latest`.
- Webhook `/webhooks/vnpay/ipn`, `/webhooks/momo/ipn`; bước xác nhận dùng chung với Đối soát: khoá Đơn → ghi Payment → chuyển Giữ hàng thành trừ tồn + Hàng chờ xuất → `PLACED`. Sai số tiền hoặc tiền về cho đơn không còn chờ: Cờ + yêu cầu Hoàn tiền, không đổi Đơn.
- Email qua luồng outbox/email của [Ticket 35](../../35-order-notifications.md) (chuyển từ Ticket 35 ngày 23/12/2026):
  - Gửi email thanh toán thành công khi bước xác nhận chuyển đơn sang `PLACED`, kể cả khoản đến muộn vẫn được chấp nhận khi Order còn `PENDING_PAYMENT` và đủ hàng (business/05 §4.1).
  - Không gửi email đặt đơn hoặc huỷ cho đơn online chưa thanh toán.
  - Khi nhận khoản thanh toán bất ngờ cho Order đã huỷ hoặc đã được thanh toán, nếu có email người nhận thì gửi email riêng báo Mã đơn, số tiền nhận và việc đã tạo yêu cầu Hoàn tiền; nếu Order đã huỷ, nêu rõ Order vẫn huỷ và không được khôi phục. Dùng sự kiện `ordering.unexpected-payment-received`; không gửi email này cho IPN lặp của khoản thanh toán đã xử lý.
