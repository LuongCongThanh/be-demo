# 30-buyer-orders-view-and-cod-cancel: Khách hàng xem đơn và huỷ đơn COD — Spec

|  |  |
| --- | --- |
| Ticket | [30](../../../docs/supporting/plan/tasks/todo/30-buyer-orders-view-and-cod-cancel.md) (gộp 31) |
| Linked docs | business/05 §3 (T7); BR-ORD-02/05, BR-INV-07/09, BR-VCH-08; US-402, US-403; modules/ordering.md §3–5; 11-database §4 (`voucher_usages`, `order_status_histories`); ADR 0025, 0027 / — |
| API contract | `docs/openapi/openapi.json` (repo tự sinh) |
| External status | — |

## 1. What the ticket does

Khách hàng đã đăng nhập xem danh sách và chi tiết Đơn hàng của chính mình (bản chụp lúc đặt), và tự huỷ đơn COD ở `PLACED`/`CONFIRMED` (T7). Huỷ trả Hàng chờ xuất về Tồn kho kèm movement `CANCEL_RESTOCK` và trả lượt Voucher, đúng một lần kể cả khi gọi lặp hoặc đồng thời. Huỷ đơn online (T5, Hoàn tiền) thuộc Ticket 106. Mọi thứ do `checkout` (chủ bảng `orders`) làm, gọi `inventory`, `voucher` qua class công khai.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Khách hàng xem lịch sử đơn của mình, có phân trang | local | — | `GET /me/orders`: đơn `user_id` = người gọi, mới nhất trước, `{ data, meta }` | checkout storefront | — |
| AC02 | Xem chi tiết đơn và Dòng đơn theo bản chụp lúc đặt; thay đổi catalog sau đó không đổi bản ghi | local | — | `GET /orders/:code`: đọc `orders` + `order_items`, không join catalog | checkout storefront | — |
| AC03 | Đơn của Tài khoản khác trả `404`, không lộ việc đơn tồn tại | local | — | Tìm theo `order_number` **và** `user_id`; không thấy → 404 cùng message | checkout | — |
| AC04 | Chỉ huỷ trước Đang đóng gói; huỷ chỉ thành công khi chuyển trạng thái hợp lệ | local | — | `POST /orders/:code/cancel`: bảng chuyển T7 (`PLACED`/`CONFIRMED` → `CANCELLED`, actor customer, COD); cặp khác 409 | checkout | — |
| AC05 | Huỷ COD huỷ khoản thu COD, trả Hàng chờ xuất về Tồn kho kèm movement, trả lượt Voucher còn hiệu lực (`releaseUsage`) | local | — | `InventoryService.returnAwaitingDispatch`, `VoucherService.releaseUsage`; khoản thu COD: Q7 | checkout, inventory, voucher | — |
| AC06 | Khách hàng chỉ huỷ được đơn của chính mình | local | — | Cùng tra cứu chủ đơn như AC03 → 404 | checkout | — |
| AC07 | Huỷ lặp lại hoặc đồng thời không chuyển trạng thái hai lần, không trả tồn hay lượt Voucher hai lần | local | — | Một transaction: khoá Order `FOR UPDATE` → kiểm `status` → `UPDATE … WHERE status = :from` → tác động kèm | checkout | — |

To code: AC01–AC07. External: —. Cổng chung (build, typecheck, lint, boundaries, test, test:e2e, format, swagger, migrate-drift, e2e-contract-report) chạy ở verify.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /api/v1/me/orders` | New | Query `page`, `limit`, `status?` (Q3); dòng: `orderNumber`, `status`, `paymentMethod`, `total`, `itemCount`, `placedAt` | AC01 |
| `GET /api/v1/orders/:code` | New | `code` = Mã đơn; `orderNumber`, `status`, `paymentMethod`, `placedAt`, contact + địa chỉ, `subtotal`, `discount`, `shippingFee`, `total`, `voucherCode?`, `items[]` (`productName`, `sku`, `sizeName`, `colorName`, `listPrice`, `unitPrice`, `quantity`, `lineTotal`, `voucherDiscount`) | AC02, AC03 |
| `POST /api/v1/orders/:code/cancel` | New | Không body; 200 trả chi tiết đơn như trên (Q9) | AC04–AC07 |
| `POST /checkout/quote`, `POST /checkout/orders/COD` | Unchanged | Voucher hết lượt được trả lại lại dùng được (Q5) | AC05 |

New errors to handle: 401 chưa đăng nhập; 403 Tài khoản không phải Khách hàng; 404 `Order not found`; 409 `Order cannot be cancelled in status <S>` (Q4).

## 4. Screens / modules

- `checkout`: controller storefront mới cho ba route; `OrderRepository` thêm đọc theo chủ, danh sách, khoá + đổi trạng thái có điều kiện; bảng chuyển trạng thái (chỉ T7 trong Ticket này); `order_status_histories` (Q6).
- `inventory`: `returnAwaitingDispatch(orderId)` — cộng lại `quantity`, movement `CANCEL_RESTOCK` gắn đơn, xoá dòng `awaiting_dispatch_items`.
- `voucher`: `releaseUsage(orderId)` — đặt `released_at`, giảm `used_count`; `countUsages` bỏ lượt đã trả.
- Schema: `voucher_usages.released_at`; bảng `order_status_histories` (Q6).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01–AC04 | Route và module | theo ordering.md §4; module `ordering` mới | `GET /me/orders`, `GET /orders/:code`, `POST /orders/:code/cancel` trong `checkout` | theo khuyến nghị | default: ordering.md §4; `checkout` đang sở hữu `orders` | no |
| Q2 | AC02, AC03 | `:code` là gì | Mã đơn; `id` | Mã đơn (`order_number`); sai định dạng → 404 | theo khuyến nghị | default: ordering.md §4, BR-ORD-03 | no |
| Q3 | AC01 | Lọc theo trạng thái (US-402 AC1) | có `status?`; không | Thêm `status?` tuỳ chọn: US-402 AC1 cần, chi phí nhỏ | Thêm status? tuỳ chọn | user G1, 2026-12-21 | no |
| Q4 | AC04, AC07 | Mã lỗi khi huỷ sai trạng thái / huỷ lặp | 409 không `code`; 409 `code: invalid_transition` | 409 kèm `code: invalid_transition` (ADR 0025) để client hiện hướng dẫn hotline | 409 kèm code invalid_transition | user G1, 2026-12-21 | no |
| Q5 | AC05 | Trả lượt Voucher thế nào | xoá `voucher_usages`; `released_at` | Thêm `released_at`, giảm `used_count`, `countUsages` lọc `released_at IS NULL` | theo khuyến nghị | default: 11-database §4 `voucher_usages` | no |
| Q6 | AC04 | Ghi lịch sử trạng thái | thêm `order_status_histories` + ghi T7; để Ticket 53 | Thêm bảng, ghi T7 (actor `buyer`): không ghi thì mất người huỷ, Ticket 53 cần hiện | Tạo order_status_histories, ghi T7 actor buyer | user G1, 2026-12-21 | no |
| Q7 | AC05 | "Huỷ khoản thu COD" | không làm gì; tạo `cod_collections` | Không có bảng `cod_collections` nên không có gì để huỷ; ghi vào report | theo khuyến nghị | default: 11-database §5 (chưa có bảng) | no |
| Q8 | AC04 | Email "Đơn đã huỷ", outbox | làm ở đây; Ticket 35 | Ngoài phạm vi: không AC nào nêu, chưa có `outbox_events` | theo khuyến nghị | default: scope = AC; Ticket 35 | no |
| Q9 | AC04 | Response của cancel | 200 chi tiết đơn; 204 | 200 trả chi tiết đơn (trạng thái mới) | 200 trả chi tiết đơn | user G1, 2026-12-21 | no |
| Q10 | AC02 | Mã vận đơn GHN (US-402 AC2) | có; bỏ | Bỏ: chưa có `shipments` (Ticket 32) | theo khuyến nghị | default: 11-database §5 | no |
| Q11 | AC03 | Đơn lịch sử `user_id IS NULL` | 404 | 404 như đơn người khác | theo khuyến nghị | default: ordering.md §5.3 | no |
| Q12 | AC07 | Cạnh tranh huỷ | khoá Order; chỉ update có điều kiện | Khoá `FOR UPDATE` + `UPDATE … WHERE status = :from`; tác động kèm chỉ khi đổi được 1 dòng | theo khuyến nghị | default: ordering.md §3 | no |
| Q13 | AC05 | Lượt Voucher của đơn huỷ khi Voucher đã hết hạn | vẫn trả; không trả | Vẫn đặt `released_at`, giảm `used_count`; "còn hiệu lực" = lượt chưa trả | Vẫn trả lượt khi Voucher hết hạn hoặc tắt | user G1, 2026-12-21 | no |

New glossary terms: none (Đơn hàng, Dòng đơn hàng, Hàng chờ xuất, Voucher đã có).
