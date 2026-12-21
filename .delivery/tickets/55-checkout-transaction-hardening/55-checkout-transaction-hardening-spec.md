# 55-checkout-transaction-hardening: Gia cố transaction đặt đơn: thứ tự khoá, khoá và đóng giỏ, sinh lại Mã đơn, bỏ import thừa — Spec

|  |  |
| --- | --- |
| Ticket | [55](../../../docs/supporting/plan/tasks/done/55-checkout-transaction-hardening.md) |
| Linked docs | ADR 0009, 0027; `architecture/04-data-flows.md` §4, §7; `modules/{ordering,cart}.md` |
| API contract | `docs/openapi/openapi.json` (sinh từ code; không đổi) |
| External status | — |

## 1. What the ticket does

Bốn sửa nhỏ trong transaction đặt đơn COD, không đổi API: Giá khuyến mãi khoá `product_variants` theo `ORDER BY id` như checkout (55); checkout khoá giỏ `ACTIVE` của người mua và đóng giỏ sang `CHECKED_OUT` trong cùng transaction (87, ADR 0009); trùng `order_number` thì sinh lại Mã đơn qua savepoint, tối đa 3 lần (91); bỏ `PaymentModule` khỏi `CheckoutModule` (92). Đường dẫn trong ticket là layout cũ: `application/` → `services/`, `domain/` → `models/`, `infrastructure/` → `data/`.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-21 | người dùng sau PR #338 (Q1 mới) | AC05, AC06, AC07 | changed | "Chỉ bỏ dòng đã đặt" khỏi giỏ; giỏ `CHECKED_OUT` khi hết dòng | S2: `cart.service.ts`, `cart.repository.ts`, `prisma-cart.repository.ts`, `place-cod-order.service.ts`; TC-CART-011..014, TC-CHK-007..010 | publish |
| AC01 | `lockVariants` khoá theo `ORDER BY id`, cùng thứ tự với checkout | local | — | Thêm `ORDER BY id` vào `PrismaSalePriceRepository.lockVariants` | `catalog/pricing` | — |
| AC02 | Rà mọi `FOR UPDATE` trên `product_variants`/`inventory_levels`; khoá nhiều dòng thì `ORDER BY id`; ghi danh sách trong report | local | — | Danh sách rà vào report; chỉ sửa chỗ khoá nhiều dòng thiếu thứ tự | `catalog`, `inventory` | — |
| AC03 | Test integration Postgres thật: sửa Giá KM của hai Biến thể song song với đặt đơn chứa hai Biến thể đó theo thứ tự ngược, không deadlock | local | — | Spec system mới, app thật | `test/system` | — |
| AC04 | Hành vi và Swagger không đổi | local | — | `openapi:write` diff rỗng; test API hiện có xanh | — | — |
| AC05 | E2e: đặt đơn COD xong, đọc lại giỏ; kỳ vọng giỏ không còn `ACTIVE` | local | — | `GET /cart/me` sau đặt đơn trả giỏ mới, rỗng | `test/storefront` | — |
| AC06 | Checkout khoá dòng `carts` theo thứ tự khoá ADR 0009, cùng transaction đặt đơn, rồi đặt `CHECKED_OUT` (Q1 mới: chỉ khi giỏ hết dòng; dòng đã đặt rời giỏ) | local | — | `CartModule` export `checkOutOrderedItems`; `PlaceCodOrderService` gọi sau khoá Tính thử | `cart`, `checkout` | — |
| AC07 | Test đồng thời: sửa giỏ và đặt đơn cùng lúc không làm đơn lệch với quote | local | — | Spec system: song song thêm dòng giỏ + đặt đơn; dòng đơn = dòng Tính thử | `test/system` | — |
| AC08 | Bỏ phần "partial" của ADR 0009 khi xong (không viết ADR mới: giữ ADR 0009, Q1) | local | — | ADR 0009 `implementation: done`; sửa ghi chú "chưa triển khai" ở 04-data-flows §4, `ordering.md`, `cart.md` | docs | — |
| AC09 | Bộ sinh Mã đơn qua provider; `OrderRepository.create` báo riêng trùng `order_number`; thử lại tối đa 3 lần ở application | local | — | `OrderNumberGenerator` (mặc định `newOrderNumber`); kết quả `duplicate-order-number`; vòng 3 lần | `checkout` | — |
| AC10 | BR-ORD-03: trùng lần đầu → `201` Mã đơn khác; trùng 3 lần → lỗi, không Order/Hàng chờ xuất/lượt Voucher/Tồn kho đổi; trùng `quote_id` vẫn `409` | local | — | Unit application + spec system đếm bản ghi | `checkout` | — |
| AC11 | Sửa 04-data-flows §7: bỏ "Hiện tại chưa thử lại", ghi số 3 | local | — | Sửa doc | docs | — |
| AC12 | Bỏ `PaymentModule` khỏi `CheckoutModule.imports`; app khởi động thiếu env VNPay/MoMo; grep không còn kết quả | local | — | Xoá import; kiểm app boot không có biến cổng | `checkout` | — |

To code: AC01–AC12. External: none.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /api/v1/checkout/orders/COD` | changed (hành vi) | Không đổi request/response; giỏ `ACTIVE` của người mua thành `CHECKED_OUT`; trùng Mã đơn không còn `500` | AC05, AC06, AC10 |
| `POST/PATCH /api/v1/admin/.../sale-prices` | unchanged | Chỉ thứ tự khoá | AC01 |

New errors to handle: hết 3 lần trùng Mã đơn → `500` (lỗi không nghiệp vụ, có log). Sửa giỏ chờ khoá khi giỏ vừa bị đóng → `404 Cart not found` (hành vi có sẵn của `lockActiveCart`).

## 4. Screens / modules

- `cart`: thêm hàm công khai cho checkout (khoá `ACTIVE` theo `id`, trừ dòng đã đặt, hết dòng thì `CHECKED_OUT`); không có giỏ `ACTIVE` → bỏ qua. Lần đọc/sửa giỏ sau đó tạo giỏ mới như hiện nay.
- `checkout`: thứ tự khoá đặt đơn: Idempotency-Key → `carts` → `checkout_quotes` → `product_variants` (id) → `inventory_levels` (variant_id) → `vouchers`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-21 | người dùng sau PR #338 (Q1 mới) | AC05, AC06, AC07 | changed | "Chỉ bỏ dòng đã đặt" khỏi giỏ; giỏ `CHECKED_OUT` khi hết dòng | S2: `cart.service.ts`, `cart.repository.ts`, `prisma-cart.repository.ts`, `place-cod-order.service.ts`; TC-CART-011..014, TC-CHK-007..010 | publish |
| Q1 | AC06 | Tính thử nhận dòng từ client, không đọc giỏ: đóng giỏ thế nào | đóng giỏ / đóng khi khớp quote / ADR mới chỉ bớt dòng | Khoá giỏ ACTIVE rồi CHECKED_OUT, không so dòng | Đặt đơn chỉ bỏ khỏi giỏ đúng Biến thể và số lượng của Tính thử (dòng về 0 thì xoá); giỏ CHECKED_OUT khi hết dòng. Khoá giỏ sau khoá Tính thử. Thay quyết định đóng cả giỏ. | user 2026-12-21 sau PR #338 | no (ADR 0009) |
| Q2 | AC09 | Cách thử lại trong cùng transaction | ON CONFLICT DO NOTHING / savepoint | Savepoint quanh create: giữ Prisma create lồng items | Savepoint trong `PrismaOrderRepository.create` | default: ticket cho chọn trong plan; ít SQL tay hơn | no |
| Q3 | AC06 | Khoá giỏ ở đâu trong thứ tự khoá | trước / sau Tính thử | Sau Idempotency-Key, trước Tính thử | Trước `checkout_quotes` | ordering.md §5.1 bước 1, ADR 0009 (lúc bắt đầu checkout) | no |
| Q4 | — | Đích giao | review / commit / push / pr | pr | pr | default: SKILL.md Delivery target, git.flow pr | no |
| Q5 | AC12 | Ticket 92 chỉ làm khi Ticket 29 phần 02 chưa bắt đầu | làm / wontfix | Làm | Làm: 29/issues/02 `Status: todo`, 29 tạm dừng | README plan, 29-online-payment/issues/02, 2026-12-21 | no |
| Q6 | AC10 | Hết 3 lần trùng Mã đơn trả gì | 500 / 503 / 409 | 500 có log (Error thường) | 500; AllExceptionsFilter log .error, service không log lại | ticket: lỗi 5xx có log; .claude/rules/error-logging.md | no |

New glossary terms: none.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-21 | người dùng sau PR #338 (Q1 mới) | AC05, AC06, AC07 | changed | "Chỉ bỏ dòng đã đặt" khỏi giỏ; giỏ `CHECKED_OUT` khi hết dòng | S2: `cart.service.ts`, `cart.repository.ts`, `prisma-cart.repository.ts`, `place-cod-order.service.ts`; TC-CART-011..014, TC-CHK-007..010 | publish |
