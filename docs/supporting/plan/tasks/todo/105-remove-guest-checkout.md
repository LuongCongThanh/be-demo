---
status: todo
pr:
blocked-by: []
---

# Remove guest cart and guest checkout

Cross-repo blocked by: Storefront phải bắt đăng nhập trước khi thêm vào giỏ; phát hành cùng đợt với Backend.

## Yêu cầu

**Vấn đề.** [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản: chỉ Khách hàng Hoạt động đang đăng nhập mới có Giỏ hàng và đặt đơn (BR-CRT-01, BR-ORD-12). `business/` và GLOSSARY đã sửa ngày 2026-12-09. Code, tài liệu kiến trúc và test vẫn theo [ADR 0011](../../../../canonical/adr/0011-guest-identity-by-order-code-and-phone.md): giỏ vãng lai qua header `X-Cart-Session`, `POST /cart/merge`, checkout cho Khách vãng lai, `user_id` nullable.

**Phạm vi.**

- [ ] Cart: bỏ giỏ vãng lai và header `X-Cart-Session` (`cart-session.decorator.ts` và spec), bỏ `cart-merge.service.ts` và endpoint gộp giỏ; mọi route giỏ chỉ cho `CUSTOMER` đã đăng nhập. Sửa `cart.service.ts`, `cart.repository.ts`, `prisma-cart.repository.ts`, `cart.controller.ts`, `cart-response.dto.ts`, `cart.module.ts`.
- [ ] Checkout: Tính thử và đặt đơn chỉ cho `CUSTOMER` Hoạt động đã đăng nhập; bỏ nhánh Khách vãng lai, bỏ xin đồng ý ở checkout (CMP-01) và kênh đồng ý `checkout` (CMP-02). Sửa mô tả tag `STOREFRONT_CHECKOUT` trong `src/common/swagger/api-tags.ts`.
- [ ] Dữ liệu: quyết định `carts.user_id`, `orders.user_id`, `checkout_quotes.user_id` có chuyển sang `NOT NULL` không. Nếu chuyển, kiểm kê dòng `user_id` null trên snapshot trước (giỏ vãng lai xoá được; đơn vãng lai đã có thì giữ, không gán chủ đoán), rồi viết migration. `voucher_usages.user_id` giữ nullable nếu vẫn cần đếm theo số điện thoại (BR-VCH-07). Ghi quyết định vào `## Kết quả`.
- [ ] Tài liệu kiến trúc: bỏ Khách vãng lai, giỏ vãng lai, gộp giỏ, tra cứu đơn bằng Mã đơn + số điện thoại và kênh đồng ý `checkout` ở `architecture/01-overview.md`, `02-modules.md`, `03-api.md`, `04-data-consistency.md`, `05-auth-security.md` (cả giới hạn tra cứu theo IP ở mục 7), `06-integrations.md`, `07-async-events-jobs.md`, `11-database.md`, và `modules/README.md`, `auth.md`, `cart.md`, `compliance.md`, `notifications.md`, `ordering.md`, `payments.md`.
- [ ] `testing/traceability.md`: đã đánh dấu Bỏ và thêm dòng BR-ORD-12 ngày 2026-12-09; khi viết test thì cập nhật cột Test của BR-CRT-01 và BR-ORD-12.
- [ ] Test: sửa `test/storefront/cart/cart.e2e-spec.ts` và `test/storefront/checkout/checkout.e2e-spec.ts` sang Khách hàng đã đăng nhập; xoá `test/storefront/cart/cart-merge.e2e-spec.ts`. Thêm e2e: chưa đăng nhập gọi giỏ hoặc checkout nhận 401; Tài khoản Vô hiệu hoá không đặt đơn được.
- [x] Ticket liên quan: chuyển Ticket [69](../wontfix/69-guest-cart-read-extends-ttl.md), [71](../wontfix/71-expired-guest-cart-session.md) và [90](../wontfix/90-hash-guest-cart-session.md) sang `tasks/wontfix/` với lý do ADR 0027; thu hẹp Ticket [30](30-buyer-order-access.md) còn phần Khách hàng xem lịch sử và chi tiết đơn. Đã làm ngày 2026-12-09 trong PR tài liệu của [map lát cắt COD](../../initiatives/five-day-cod-slice/map.md). Khi gỡ code, xoá luôn các case `it.skip` của BR-CRT-02 trong `test/storefront/cart/cart.e2e-spec.ts`.
- [ ] Khi xong: ADR 0027 `implementation: done` và cập nhật mục Trạng thái triển khai.

**Ngoài phạm vi.** Đổi `business/` và GLOSSARY (đã xong); chặn theo số điện thoại; xử lý đơn vãng lai cũ ngoài việc giữ nguyên dữ liệu; triển khai UI ở repo Storefront.

**Tiêu chí hoàn tất.**

- [ ] Không còn route, header hay service nào cho giỏ hoặc đơn vãng lai; OpenAPI không còn `X-Cart-Session` và `/cart/merge`.
- [ ] `grep -ri "vãng lai\|X-Cart-Session\|cart/merge"` trong `docs/canonical/architecture/` chỉ còn ghi chú lịch sử trỏ tới ADR 0027.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt.

## Kết quả

Chưa triển khai. Tạo ngày 2026-12-09 khi chủ dự án quyết định bỏ mua hàng không cần Tài khoản.
