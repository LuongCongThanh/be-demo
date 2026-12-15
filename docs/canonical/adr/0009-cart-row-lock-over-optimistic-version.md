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

Checkout và các thao tác sửa Giỏ hàng chạy đồng thời được phối hợp bằng `SELECT ... FOR UPDATE` trên dòng `carts` lúc bắt đầu checkout, không dùng cột `carts.version` kiểu optimistic. Giỏ có đúng một chủ: một Tài khoản Khách hàng, hoặc một cookie Khách vãng lai (BR-CRT-01). (Ghi chú 2026-12-07: Ticket 66 đã đổi cookie sang header `X-Cart-Session`.) (Ghi chú 2026-12-09: [ADR 0027](./0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản: giỏ chỉ còn chủ là Tài khoản Khách hàng, không còn gộp giỏ; tranh chấp chỉ còn từ nhiều tab.) Tranh chấp chỉ đến từ cùng một người (nhiều tab, gộp giỏ khi đăng nhập — BR-CRT-03), hiếm và ngắn, nên row lock đơn giản hơn việc kiểm tra-và-tăng version ở mọi thao tác.

Gộp giỏ khi đăng nhập cũng khoá cả hai giỏ theo thứ tự `id` tăng dần để tránh deadlock. (Ghi chú 2026-12-09: [ADR 0027](./0027-customer-account-required-to-buy.md) bỏ Gộp giỏ, nên câu này không còn áp dụng.)

## Các phương án đã cân nhắc

Optimistic version — hợp khi nhiều actor cùng sửa một bản ghi, không phải giỏ cá nhân.

## Hệ quả

ADR gốc không ghi riêng mục này.

## Trạng thái triển khai

- Đã có: mọi thao tác sửa giỏ khoá dòng `carts` (`CartService`, hàm private `lockActiveCart`); gộp giỏ khoá cả hai giỏ theo `id` tăng dần (`PrismaCartRepository.lockCarts`, `CartMergeService`).
- Code làm khác: checkout không khoá giỏ. `PlaceCodOrderService` chỉ khoá dòng Tính thử (`checkout/application/place-cod-order.service.ts:57`); Tính thử nhận dòng hàng từ client, không đọc giỏ. Không chỗ nào đặt `CHECKED_OUT`, nên giỏ vẫn `ACTIVE` và còn đủ dòng sau khi đặt đơn. Theo dõi: [Ticket 55 (gộp 87)](../../supporting/plan/tasks/todo/55-checkout-transaction-hardening.md).
