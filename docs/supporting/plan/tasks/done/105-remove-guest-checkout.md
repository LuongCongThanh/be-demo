---
status: done
pr: #334
blocked-by: []
---

# Bỏ giỏ và checkout cho Khách vãng lai, sửa hai lỗi còn lại của giỏ

Cross-repo blocked by: Storefront phải bắt đăng nhập trước khi thêm vào giỏ; phát hành cùng đợt với Backend.

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 70, Ticket 72 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 105 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**Vấn đề.** [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản cho đơn mới: chỉ Khách hàng Hoạt động đang đăng nhập mới có Giỏ hàng và đặt đơn (BR-CRT-01, BR-ORD-12). Business/GLOSSARY đã cập nhật. Source hiện tại còn giỏ vãng lai qua `X-Cart-Session`, `POST /cart/merge` và checkout chưa đăng nhập. Đơn hàng lịch sử chưa gắn Tài khoản phải được giữ nguyên, không gán chủ; yêu cầu hỗ trợ ẩn danh thuộc CMP-05.9 và [Ticket 114 (gộp 115)](../todo/114-data-erasure-requests.md).

**Phạm vi.**

- [x] Cart: bỏ giỏ vãng lai và header `X-Cart-Session` (`cart-session.decorator.ts` và spec), bỏ `cart-merge.service.ts` và endpoint gộp giỏ; mọi route giỏ chỉ cho `CUSTOMER` đã đăng nhập. Sửa `cart.service.ts`, `cart.repository.ts`, `prisma-cart.repository.ts`, `cart.controller.ts`, `cart-response.dto.ts`, `cart.module.ts`.
- [x] Checkout: Tính thử và đặt đơn chỉ cho `CUSTOMER` Hoạt động đã đăng nhập; bỏ nhánh Khách vãng lai, bỏ xin đồng ý ở checkout (CMP-01) và kênh đồng ý `checkout` (CMP-02). Sửa mô tả tag `STOREFRONT_CHECKOUT` trong `src/common/swagger/api-tags.ts`.
- [x] Dữ liệu: `carts.user_id` và chủ sở hữu quote mới phải là Tài khoản Khách hàng; kiểm kê dòng null trước migration, không tự gán chủ. Giữ `orders.user_id` nullable để bảo toàn Đơn hàng lịch sử chưa gắn; mọi Đơn hàng mới phải gắn Tài khoản ở use case. Không gán Tài khoản cho đơn cũ; dùng quan hệ riêng ở [Ticket 114 (gộp 115)](../todo/114-data-erasure-requests.md). Giữ nguyên các dòng `voucher_usages` lịch sử có `user_id = null`, không gán chủ; số điện thoại chụp lúc đặt tiếp tục được dùng để đếm theo BR-VCH-07. Mọi lượt dùng Voucher của đơn mới phải gắn `user_id`. Ghi chi tiết kiểm kê/migration vào `## Kết quả`.
- [x] Không chuyển TTL 30 ngày của Giỏ hàng vãng lai thành TTL của Giỏ hàng Khách hàng; thời hạn lưu Giỏ hàng Khách hàng chưa được quy định (BR-CRT-02, câu hỏi mở ở `modules/cart.md`).
- [x] Tài liệu kiến trúc: phân biệt mục tiêu với as-built ở `architecture/01-system.md`, `03-api.md`, `04-data-flows.md`, `05-auth-security.md`, `11-database.md`, và `architecture/README.md`, `auth.md`, `cart.md`, `administration.md`, `notifications.md`, `ordering.md`, `payments.md`. Bỏ guest cart/merge/lookup và consent mới ở checkout khỏi thiết kế mục tiêu; giữ ghi chú as-built cần thiết cho đến khi code được gỡ, và giữ riêng lịch sử đơn chưa gắn theo [Ticket 114 (gộp 115)](../todo/114-data-erasure-requests.md).
- [x] `testing/traceability.md`: phản ánh US-509/CMP-03 (không hỏi ở checkout), CMP-05.9/US-1101 AC7, và quy tắc đơn mới có Tài khoản nhưng lịch sử vẫn nullable; khi code thay đổi thì cập nhật cột Test của BR-CRT-01 và BR-ORD-12.
- [x] Test: sửa `test/storefront/cart/cart.e2e-spec.ts` và `test/storefront/checkout/checkout.e2e-spec.ts` sang Khách hàng đã đăng nhập; xoá `test/storefront/cart/cart-merge.e2e-spec.ts`. Thêm e2e: chưa đăng nhập gọi giỏ hoặc checkout nhận 401; Tài khoản Vô hiệu hoá không đặt đơn được.
- [x] Ticket liên quan: chuyển Ticket [69](../wontfix/69-guest-cart-read-extends-ttl.md), [71](../wontfix/71-expired-guest-cart-session.md) và [90](../wontfix/90-hash-guest-cart-session.md) sang `tasks/wontfix/` với lý do ADR 0027; thu hẹp Ticket [30](../todo/30-buyer-orders-view-and-cod-cancel.md) còn phần Khách hàng xem lịch sử và chi tiết đơn. Đã làm ngày 2026-12-09 trong PR tài liệu của [map lát cắt COD](../../initiatives/five-day-cod-slice/map.md). Khi gỡ code, xoá luôn các case `it.skip` của BR-CRT-02 trong `test/storefront/cart/cart.e2e-spec.ts`.
- [x] Khi xong: ADR 0027 `implementation: done` và cập nhật mục Trạng thái triển khai.

**Ngoài phạm vi.** Đổi business/GLOSSARY (đã xong); chặn mua hàng theo số điện thoại; tự gán hoặc liên kết Đơn hàng lịch sử chưa gắn Tài khoản; triển khai UI ở repo Storefront. Hỗ trợ xác minh và ẩn danh hồ sơ lịch sử thuộc [Ticket 114 (gộp 115)](../todo/114-data-erasure-requests.md).

**Tiêu chí hoàn tất.**

- [x] Không còn route, header hay service nào cho giỏ/checkout/tra cứu đơn mới khi chưa đăng nhập; OpenAPI không còn `X-Cart-Session`, `/cart/merge` hoặc endpoint tra cứu bằng Mã đơn + số điện thoại. Đơn hàng lịch sử chưa gắn vẫn được giữ nguyên.
- [x] Tài liệu kiến trúc mô tả account-only là thiết kế mục tiêu; các nhắc tới luồng cũ chỉ nằm trong ghi chú as-built, lịch sử hoặc hướng dẫn chuyển đổi, không trong hợp đồng mục tiêu.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt.

### Phần gộp từ Ticket 70: Giỏ từ chối Biến thể của Sản phẩm không đang bán

**Nguồn:** BR-CAT-07 (chỉ Sản phẩm `ACTIVE` hiện và mua được). Phát hiện ở ticket [59](../done/59-cart-e2e.md).

**Lỗi:** `POST /cart/items` với Biến thể `ACTIVE` của Sản phẩm `DRAFT` trả 201 và thêm dòng vào giỏ; kỳ vọng 404 như Biến thể `ARCHIVED`. `CartService.addItem` chỉ kiểm `variant.status`.

**Thêm (2026-12-18, Ticket 80):** cùng lỗi với Sản phẩm `ACTIVE` đã tắt Hàng có sẵn (BR-CAT-01, BR-CAT-02): Biến thể của nó vẫn thêm được vào giỏ, chỉ checkout từ chối. Điều kiện "mua được" của Biến thể ở giỏ gồm cả Hàng có sẵn đang bật; bỏ `it.skip` của case "BR-CAT-01: a Variant of a product with ready-to-wear off cannot be added…" trong `test/storefront/cart/cart.e2e-spec.ts`.

**Việc cần làm:** điều kiện "mua được" của Biến thể gồm cả trạng thái Sản phẩm (trong `CatalogService.getVariantSummaries` hoặc nơi giỏ hỏi). Bỏ `it.skip` của case "availability…" trong `test/storefront/cart/cart.e2e-spec.ts`. Ticket 105 gỡ luồng gộp giỏ nên không kiểm thử hoặc sửa hành vi gộp.

#### Tiêu chí nghiệm thu

- [x] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

### Phần gộp từ Ticket 72: `itemId` của giỏ không phải UUID trả 404 hoặc 400, không phải 500

**Nguồn:** phát hiện ở ticket [59](../done/59-cart-e2e.md).

**Lỗi:** `PATCH /cart/me/items/not-a-uuid` trả 500: route `cart/me/items/:itemId` không có `ParseUUIDPipe`, Prisma ném lỗi định dạng UUID và filter chung map thành 500.

**Việc cần làm:** thêm `ParseUUIDPipe` cho `itemId` ở hai route PATCH và DELETE của giỏ Khách hàng (route giỏ vãng lai do [Ticket 105](105-remove-guest-checkout.md) gỡ, theo ADR 0027), hoặc map lỗi định dạng thành 404 theo quy ước API; cập nhật contract nếu response đổi. Bỏ `it.skip` của case "an itemId that is not a UUID…" trong `test/storefront/cart/cart.e2e-spec.ts` (sửa kỳ vọng nếu chọn 400).

#### Tiêu chí nghiệm thu

- [x] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

Xong ngày 2026-12-21, [PR #334](https://github.com/LuongCongThanh/be-demo/pull/334). Spec, plan và report: `.delivery/tickets/105-remove-guest-checkout/`.

- Giỏ và checkout chỉ cho `CUSTOMER` đã đăng nhập: chỉ còn `/cart/me*`; bỏ `X-Cart-Session`, route giỏ vãng lai, `POST /cart/merge`, `CartMergeService`, `OptionalCustomerAuthGuard`. Chưa đăng nhập 401, Nhân viên 403, Tài khoản Vô hiệu hoá 401. Quote và Đơn hàng mới gắn `userId`; đặt đơn bằng quote của Tài khoản khác bị 403.
- Phần gộp 70: thêm vào giỏ hỏi `CatalogService.assertVariantSellable` (cùng luật với checkout); Sản phẩm không `ACTIVE` hoặc tắt Hàng có sẵn trả 404. Phần gộp 72: `ParseUUIDPipe` cho `itemId`, sai định dạng trả 400.
- Kiểm kê và migration. `20261221100000_account_only_carts` đếm giỏ `user_id IS NULL` bằng `RAISE NOTICE` rồi xoá chúng (giỏ vãng lai không có chủ để gán); `carts.user_id` NOT NULL; bỏ `session_id`, `expires_at`, `carts_guest_expiry_idx`, giá trị `MERGED`. Số giỏ bị xoá trên DB thật chỉ biết khi deploy: đọc dòng `NOTICE` trong log migrate. `20261221110000_account_only_checkout` thêm CHECK `checkout_quotes_user_required` NOT VALID (quote cũ chưa gắn giữ nguyên, quote mới phải có chủ) và bỏ kênh đồng ý `CHECKOUT`; migration dừng nếu còn Bằng chứng đồng ý kênh này. `orders.user_id` và `voucher_usages.user_id` vẫn nullable cho dữ liệu lịch sử; không gán chủ cho dòng cũ.
- Không thêm TTL cho giỏ Khách hàng (BR-CRT-02 vẫn là câu hỏi mở). ADR 0027 `implementation: done`. Traceability: BR-CRT-01, BR-ORD-08, BR-ORD-12 `PASS`.
- Kiểm thử: `npm test` 809/809; `npm run test:e2e` 536 đạt, 3 skipped có từ trước; `lint`, `typecheck`, `conventions:check`, `migrate-drift` xanh.
