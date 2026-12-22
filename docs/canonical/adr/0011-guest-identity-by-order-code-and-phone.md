---
status: superseded
date: 2026-11-05
implementation: partial
supersedes: []
superseded-by: [0027]
---

# Khách vãng lai được nhận diện bằng Mã đơn + số điện thoại; đơn chỉ gắn vào Tài khoản qua email đã xác thực

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Khách vãng lai không có Tài khoản. Giỏ gắn với cookie (30 ngày); sau khi đặt, Khách vãng lai thao tác với đơn trong 30 phút, sau đó phải tra cứu bằng **Mã đơn + số điện thoại** khớp nhau, mỗi lần tra cứu đúng mở quyền 30 phút (`business/02-actors-permissions.md` §2). (Ghi chú 2026-12-07: Ticket 66 đã đổi cookie giỏ sang header `X-Cart-Session`.) Mã đơn ngẫu nhiên, không đoán được (BR-ORD-03); tra cứu sai bị giới hạn theo IP và luôn trả "Không tìm thấy đơn" (US-401).

Đơn vãng lai chỉ được gắn vào Tài khoản Khách hàng khi **email trùng và đã xác thực** (BR-ORD-08) — không bao giờ theo số điện thoại, vì số điện thoại không được xác thực.

## Các phương án đã cân nhắc

Bắt buộc tạo tài khoản (giảm tỉ lệ chuyển đổi, trái US-301); magic link qua email (email là tuỳ chọn với Khách vãng lai); gắn theo số điện thoại (ai biết số người khác là chiếm được lịch sử đơn).

## Hệ quả

`orders.user_id` và `carts.user_id` nullable; Order lưu thông tin liên hệ; quyền thao tác của Khách vãng lai là một phiên ngắn hạn gắn với một đơn, không phải một Tài khoản.

## Trạng thái triển khai

- Đã có: `orders.user_id` và `carts.user_id` nullable; Order lưu họ tên, số điện thoại và email liên hệ; Mã đơn `FS<YYMM>-` + 6 ký tự ngẫu nhiên (`newOrderNumber`).
- Code làm khác: giỏ Khách vãng lai nhận diện bằng header `X-Cart-Session`, không phải cookie (Ticket 66).
- Không làm (bỏ theo [ADR 0027](./0027-customer-account-required-to-buy.md)): phiên 30 phút sau khi đặt, tra cứu bằng Mã đơn + số điện thoại, gắn đơn vãng lai vào Tài khoản qua email đã xác thực. [Ticket 30](../../supporting/plan/tasks/done/30-buyer-orders-view-and-cod-cancel.md) chỉ giao phần Khách hàng xem và huỷ đơn của mình.
- (Ghi chú 2026-12-09: Thay hẳn bởi [ADR 0027](./0027-customer-account-required-to-buy.md). Phần đã có trong code được gỡ theo [Ticket 105](../../supporting/plan/tasks/done/105-remove-guest-checkout.md); phần chưa có không làm nữa.)
