---
status: accepted
date: 2026-09-18
implementation: partial
supersedes: []
superseded-by: [0027]
---

# Dùng row lock cho Giỏ hàng khi checkout, không dùng cột version

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Các thao tác sửa Giỏ hàng và checkout được thiết kế để phối hợp bằng `SELECT ... FOR UPDATE` trên dòng `carts`, không dùng cột `carts.version` kiểu optimistic. Theo thiết kế hiện hành sau [ADR 0027](./0027-customer-account-required-to-buy.md), Giỏ hàng chỉ thuộc về Khách hàng Hoạt động đã đăng nhập (BR-CRT-01); tranh chấp còn lại chủ yếu là từ nhiều tab của cùng một người, hiếm và ngắn, nên row lock đơn giản hơn việc kiểm tra-và-tăng version ở mọi thao tác.

Giỏ vãng lai, Gộp giỏ và khoá hai giỏ theo thứ tự `id` tăng dần thuộc thiết kế cũ đã bị bỏ theo ADR 0027; Ticket 105 gỡ phần còn lại khỏi code.

## Các phương án đã cân nhắc

Optimistic version — hợp khi nhiều actor cùng sửa một bản ghi, không phải giỏ cá nhân.

## Hệ quả

ADR gốc không ghi riêng mục này.

## Trạng thái triển khai

- As-built: code hiện tại khoá dòng `carts` khi sửa giỏ và vẫn còn luồng gộp giỏ vãng lai; Ticket 105 gỡ luồng cũ này.
- Code làm khác: checkout không khoá giỏ. `PlaceCodOrderService` chỉ khoá dòng Tính thử (`checkout/application/place-cod-order.service.ts:57`); Tính thử nhận dòng hàng từ client, không đọc giỏ. Không chỗ nào đặt `CHECKED_OUT`, nên giỏ vẫn `ACTIVE` và còn đủ dòng sau khi đặt đơn. Theo dõi: [Ticket 87](../../supporting/plan/tasks/todo/87-checkout-locks-and-closes-cart.md).
