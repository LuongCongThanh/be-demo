# 105-remove-guest-checkout: Bỏ giỏ và checkout cho Khách vãng lai, sửa hai lỗi còn lại của giỏ — Spec

|  |  |
| --- | --- |
| Ticket | [105](../../../docs/supporting/plan/tasks/todo/105-remove-guest-checkout.md) |
| Linked docs | ADR 0027, 0032; business 04, 06; `modules/cart.md`, `catalog.md` §11 |
| API contract | `docs/openapi/openapi.json` (sinh từ code) |
| External status | Storefront bắt đăng nhập, phát hành cùng đợt (chưa rõ) |

## 1. What the ticket does

Thực thi ADR 0027 ở Backend: chỉ Khách hàng Hoạt động đang đăng nhập mới có Giỏ hàng, Tính thử và đặt đơn. Gỡ giỏ vãng lai (`X-Cart-Session`, route `/cart*` không đăng nhập, TTL 30 ngày), `POST /cart/merge` và nhánh khách vãng lai của checkout; Đơn hàng lịch sử chưa gắn Tài khoản giữ nguyên. Gộp thêm hai lỗi giỏ: thêm được Biến thể của Sản phẩm không bán (Ticket 70), `itemId` không phải UUID trả 500 (Ticket 72). Code chưa từng có tra cứu đơn bằng Mã đơn + số điện thoại hay xin đồng ý ở checkout.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Cart: bỏ giỏ vãng lai, header `X-Cart-Session`, `cart-merge.service.ts` và endpoint gộp giỏ; mọi route giỏ chỉ cho `CUSTOMER` đã đăng nhập | local | Storefront bắt đăng nhập | Xoá route `/cart`, `/cart/items*`, `/cart/merge`, decorator session, service gộp, nhánh guest của service, repo, model, DTO, module | `cart` | — |
| AC02 | Checkout: Tính thử và đặt đơn chỉ cho `CUSTOMER` Hoạt động đã đăng nhập; bỏ nhánh vãng lai, kênh đồng ý `checkout`; sửa mô tả tag `STOREFRONT_CHECKOUT` | local | — | `OptionalCustomerAuthGuard` → `@AuthorizeAccountType('CUSTOMER')`; `userId` bắt buộc ở quote và đặt COD; bỏ `CHECKOUT` khỏi `ConsentChannel`; sửa `api-tags.ts` | `checkout`, `compliance` | — |
| AC03 | Dữ liệu: `carts.user_id` và chủ quote mới là Tài khoản Khách hàng; kiểm kê null trước migration, không gán chủ; `orders.user_id` vẫn nullable; đơn mới và lượt Voucher mới gắn `user_id`; ghi kiểm kê vào `## Kết quả` | local | — | Migration (Q1, Q2, Q3); use case gắn `userId` cho đơn và `voucher_usages` | `prisma`, `checkout` | — |
| AC04 | Không chuyển TTL 30 ngày của giỏ vãng lai thành TTL giỏ Khách hàng | local | — | Bỏ `expires_at`, `CART_TTL_MS`, index `carts_guest_expiry_idx`; không thêm TTL mới | `cart` | — |
| AC05 | Tài liệu kiến trúc: account-only là mục tiêu; luồng cũ chỉ còn ở ghi chú as-built/lịch sử | local | — | Sửa các ghi chú "Ticket 105 sẽ gỡ" ở 03-api, 05-auth-security, 11-database, `modules/{cart,ordering,auth,administration,catalog}.md` | docs | — |
| AC06 | `traceability.md`: phản ánh US-509/CMP-03, CMP-05.9/US-1101 AC7, đơn mới có Tài khoản nhưng lịch sử nullable; cập nhật cột Test BR-CRT-01, BR-ORD-12 | local | — | Ghi `PASS` cho BR-CRT-01, BR-ORD-12 (và BR-CAT-01/07 phần giỏ nếu có dòng) ở commit đóng Ticket | docs/testing | — |
| AC07 | Test: sửa `cart.e2e-spec.ts`, `checkout.e2e-spec.ts` sang Khách hàng đã đăng nhập; xoá `cart-merge.e2e-spec.ts`; e2e chưa đăng nhập → 401; Tài khoản Vô hiệu hoá không đặt đơn | local | — | Viết lại e2e; xoá spec decorator session và case guest của `cart.service.spec.ts`; sửa `suits.e2e-spec.ts` | test | — |
| AC08 | ADR 0027 `implementation: done`, cập nhật Trạng thái triển khai | local | — | Sửa frontmatter và mục cuối ADR | docs/adr | — |
| AC09 | (70) Thêm vào giỏ Biến thể của Sản phẩm không `ACTIVE` hoặc đã tắt Hàng có sẵn trả 404, giỏ không đổi; bỏ `it.skip` hai case | local | — | `CatalogService.assertVariantSellable` (Q7) gọi từ `CartService.addItem` | `catalog`, `cart` | — |
| AC10 | (72) `itemId` không phải UUID ở PATCH/DELETE `/cart/me/items/:itemId` không trả 500; bỏ `it.skip` | local | — | `ParseUUIDPipe` → 400 (Q4) | `cart` | — |
| AC11 | OpenAPI không còn `X-Cart-Session`, `/cart/merge`, tra cứu đơn; `lint`, `typecheck`, `test`, `test:e2e` đạt | local | — | `npm run openapi:write`; chạy gate đầy đủ | toàn repo | — |

To code: AC01–AC11. External: Storefront bắt đăng nhập (ghi ở report §3, không chặn merge vào `dev`).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /cart`, `POST /cart/items`, `PATCH`/`DELETE /cart/items/:itemId` | Xoá | Route không còn → 404 | AC01 |
| `POST /cart/merge` | Xoá | Route không còn → 404 | AC01 |
| `GET/POST/PATCH/DELETE /cart/me*` | Đổi | Response bỏ `sessionId`, `expiresAt`; status bỏ `MERGED`; `:itemId` sai định dạng → 400 | AC01, AC04, AC10 |
| `POST /cart/me/items` | Đổi | Biến thể của Sản phẩm không bán → 404 | AC09 |
| `POST /checkout/quote`, `POST /checkout/orders/COD` | Đổi | Không token → 401; token không phải `CUSTOMER` → 403 (như nay) | AC02 |

New errors to handle: 401 checkout chưa đăng nhập; 400 `itemId` sai định dạng.

## 4. Screens / modules

- `cart`: chỉ còn `CartService` cho giỏ Khách hàng, `CartViewService`, port `CartRepository`/`PrismaCartRepository`; `CartStatus` = `ACTIVE | CHECKED_OUT`.
- `checkout`: quote và đặt COD nhận `userId` bắt buộc từ JWT; `place-cod-order` luôn gắn `userId` vào đơn và lượt Voucher.
- `catalog`: `assertVariantSellable(variantId)` — Biến thể có trong `findPurchasable` (Biến thể `ACTIVE`, Sản phẩm `ACTIVE`, Hàng có sẵn bật, có cân nặng); không có → 404 như Biến thể `ARCHIVED`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC03 | Giỏ vãng lai đang có (`user_id` null) khi đặt `carts.user_id NOT NULL` | Migration xoá giỏ null và dòng của nó; giữ cột nullable + CHECK | Xoá: giỏ không phải hồ sơ cần giữ, ADR 0027 bỏ giỏ vãng lai; đếm số dòng trước khi xoá, ghi `## Kết quả` | Xoá giỏ user_id null (dòng cascade), rồi SET NOT NULL; ghi số dòng ở Kết quả | user G1, 2026-12-21 | no |
| Q2 | AC03 | `checkout_quotes.user_id` null đang được Đơn hàng lịch sử dẫn (`orders.quote_id`, Restrict) | NOT NULL (phải xoá quote, mất liên kết đơn cũ); giữ nullable, bắt ở use case; + CHECK `NOT VALID` | Giữ nullable như `orders.user_id`, thêm CHECK `user_id IS NOT NULL NOT VALID`: chặn quote mới, không đụng lịch sử | Giữ nullable; CHECK user_id IS NOT NULL NOT VALID; use case bắt userId | user G1, 2026-12-21 | no |
| Q3 | AC02 | Bỏ giá trị `CHECKOUT` của enum `ConsentChannel` | Xoá khỏi enum DB và code; chỉ xoá khỏi code | Xoá cả hai; migration dừng nếu còn dòng `CHECKOUT` (code chưa từng ghi) để không mất Bằng chứng đồng ý | Bỏ CHECKOUT ở DB và code; migration dừng nếu còn dòng CHECKOUT | user G1, 2026-12-21 | no |
| Q4 | AC10 | `itemId` sai định dạng trả 400 hay 404 | `ParseUUIDPipe` → 400; map thành 404 | 400 bằng `ParseUUIDPipe`, như admin voucher, category; sửa kỳ vọng case e2e từ 404 sang 400 | 400 qua `ParseUUIDPipe` | default: tiền lệ repo (`admin-voucher.controller.ts:37`) | no |
| Q5 | AC02 | Mã lỗi khi chưa đăng nhập / sai loại Tài khoản / Vô hiệu hoá | 401 / 403 / 401 | Theo `@AuthorizeAccountType('CUSTOMER')` và `jwt.strategy.ts:31` sẵn có | 401 / 403 / 401 | default: route `/cart/me*` hiện có | no |
| Q6 | AC01 | Phát hành cùng Storefront | Merge vào `dev` ngay; chờ Storefront | Merge vào `dev` bình thường; ghi yêu cầu phát hành cùng đợt ở report §3 và PR; chủ repo quyết lúc release `main` | Merge vào dev; ghi phát hành cùng Storefront ở report §3, PR | user G1, 2026-12-21 | no |
| Q7 | AC09 | Kiểm "mua được" ở giỏ dùng điều kiện nào | Chỉ trạng thái + Hàng có sẵn; như checkout (`findPurchasable`, có cả cân nặng BR-CAT-06) | `assertVariantSellable` (tên ở `catalog.md` §11) gọi `findPurchasable`: giỏ và checkout cùng một luật | assertVariantSellable dùng findPurchasable, như checkout | user G1, 2026-12-21 | no |
| Q8 | AC01 | Bỏ `CartStatus.MERGED`, cột `session_id`, `expires_at`, CHECK `carts_owner_check` | Bỏ hết; giữ | Bỏ hết sau Q1: chỉ giỏ vãng lai dùng chúng | Bỏ hết | default: ticket §Phạm vi (bỏ giỏ vãng lai, AC04) | no |

New glossary terms: không.

## 6. Plan (lite mode only)

Mode: full; xem plan.
