---
status: todo
pr:
blocked-by: []
---

# Remove guest cart and guest checkout

Cross-repo blocked by: Storefront phải bắt đăng nhập trước khi thêm vào giỏ; phát hành cùng đợt với Backend.

## Yêu cầu

**Vấn đề.** [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản cho đơn mới: chỉ Khách hàng Hoạt động đang đăng nhập mới có Giỏ hàng và đặt đơn (BR-CRT-01, BR-ORD-12). Business/GLOSSARY đã cập nhật. Source hiện tại còn giỏ vãng lai qua `X-Cart-Session`, `POST /cart/merge` và checkout chưa đăng nhập. Đơn hàng lịch sử chưa gắn Tài khoản phải được giữ nguyên, không gán chủ; yêu cầu hỗ trợ ẩn danh thuộc CMP-05.9 và [Ticket 115](115-legacy-order-erasure-support.md).

**Phạm vi.**

- [ ] Cart: bỏ giỏ vãng lai và header `X-Cart-Session` (`cart-session.decorator.ts` và spec), bỏ `cart-merge.service.ts` và endpoint gộp giỏ; mọi route giỏ chỉ cho `CUSTOMER` đã đăng nhập. Sửa `cart.service.ts`, `cart.repository.ts`, `prisma-cart.repository.ts`, `cart.controller.ts`, `cart-response.dto.ts`, `cart.module.ts`.
- [ ] Checkout: Tính thử và đặt đơn chỉ cho `CUSTOMER` Hoạt động đã đăng nhập; bỏ nhánh Khách vãng lai, bỏ xin đồng ý ở checkout (CMP-01) và kênh đồng ý `checkout` (CMP-02). Sửa mô tả tag `STOREFRONT_CHECKOUT` trong `src/common/swagger/api-tags.ts`.
- [ ] Dữ liệu: `carts.user_id` và chủ sở hữu quote mới phải là Tài khoản Khách hàng; kiểm kê dòng null trước migration, không tự gán chủ. Giữ `orders.user_id` nullable để bảo toàn Đơn hàng lịch sử chưa gắn; mọi Đơn hàng mới phải gắn Tài khoản ở use case. Không gán Tài khoản cho đơn cũ; dùng quan hệ riêng ở [Ticket 115](115-legacy-order-erasure-support.md). Giữ nguyên các dòng `voucher_usages` lịch sử có `user_id = null`, không gán chủ; số điện thoại chụp lúc đặt tiếp tục được dùng để đếm theo BR-VCH-07. Mọi lượt dùng Voucher của đơn mới phải gắn `user_id`. Ghi chi tiết kiểm kê/migration vào `## Kết quả`.
- [ ] Không chuyển TTL 30 ngày của Giỏ hàng vãng lai thành TTL của Giỏ hàng Khách hàng; thời hạn lưu Giỏ hàng Khách hàng chưa được quy định (BR-CRT-02, câu hỏi mở ở `modules/cart.md`).
- [ ] Tài liệu kiến trúc: phân biệt mục tiêu với as-built ở `architecture/01-overview.md`, `02-modules.md`, `03-api.md`, `04-data-consistency.md`, `05-auth-security.md`, `06-integrations.md`, `07-async-events-jobs.md`, `11-database.md`, và `modules/README.md`, `auth.md`, `cart.md`, `compliance.md`, `notifications.md`, `ordering.md`, `payments.md`. Bỏ guest cart/merge/lookup và consent mới ở checkout khỏi thiết kế mục tiêu; giữ ghi chú as-built cần thiết cho đến khi code được gỡ, và giữ riêng lịch sử đơn chưa gắn theo [Ticket 115](115-legacy-order-erasure-support.md).
- [ ] `testing/traceability.md`: phản ánh US-509/CMP-03 (không hỏi ở checkout), CMP-05.9/US-1101 AC7, và quy tắc đơn mới có Tài khoản nhưng lịch sử vẫn nullable; khi code thay đổi thì cập nhật cột Test của BR-CRT-01 và BR-ORD-12.
- [ ] Test: sửa `test/storefront/cart/cart.e2e-spec.ts` và `test/storefront/checkout/checkout.e2e-spec.ts` sang Khách hàng đã đăng nhập; xoá `test/storefront/cart/cart-merge.e2e-spec.ts`. Thêm e2e: chưa đăng nhập gọi giỏ hoặc checkout nhận 401; Tài khoản Vô hiệu hoá không đặt đơn được.
- [x] Ticket liên quan: chuyển Ticket [69](../wontfix/69-guest-cart-read-extends-ttl.md), [71](../wontfix/71-expired-guest-cart-session.md) và [90](../wontfix/90-hash-guest-cart-session.md) sang `tasks/wontfix/` với lý do ADR 0027; thu hẹp Ticket [30](30-buyer-order-access.md) còn phần Khách hàng xem lịch sử và chi tiết đơn. Đã làm ngày 2026-12-09 trong PR tài liệu của [map lát cắt COD](../../initiatives/five-day-cod-slice/map.md). Khi gỡ code, xoá luôn các case `it.skip` của BR-CRT-02 trong `test/storefront/cart/cart.e2e-spec.ts`.
- [ ] Khi xong: ADR 0027 `implementation: done` và cập nhật mục Trạng thái triển khai.

**Ngoài phạm vi.** Đổi business/GLOSSARY (đã xong); chặn mua hàng theo số điện thoại; tự gán hoặc liên kết Đơn hàng lịch sử chưa gắn Tài khoản; triển khai UI ở repo Storefront. Hỗ trợ xác minh và ẩn danh hồ sơ lịch sử thuộc [Ticket 115](115-legacy-order-erasure-support.md).

**Tiêu chí hoàn tất.**

- [ ] Không còn route, header hay service nào cho giỏ/checkout/tra cứu đơn mới khi chưa đăng nhập; OpenAPI không còn `X-Cart-Session`, `/cart/merge` hoặc endpoint tra cứu bằng Mã đơn + số điện thoại. Đơn hàng lịch sử chưa gắn vẫn được giữ nguyên.
- [ ] Tài liệu kiến trúc mô tả account-only là thiết kế mục tiêu; các nhắc tới luồng cũ chỉ nằm trong ghi chú as-built, lịch sử hoặc hướng dẫn chuyển đổi, không trong hợp đồng mục tiêu.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt.

## Kết quả

Chưa triển khai. Tạo ngày 2026-12-09 khi chủ dự án quyết định bỏ mua hàng không cần Tài khoản.
