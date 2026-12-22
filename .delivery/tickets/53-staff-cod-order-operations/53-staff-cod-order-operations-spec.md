# 53-staff-cod-order-operations: Staff xử lý đơn COD cơ bản — Spec

|  |  |
| --- | --- |
| Ticket | [53](../../../docs/supporting/plan/tasks/done/53-staff-cod-order-operations.md) |
| Linked docs | business/05 §3 (T6–T9); BR-ORD-05/11, BR-INV-09, BR-VCH-08; US-601 AC1, US-602, US-604 AC1; business/02 §3.2; modules/ordering.md §3–5; 11-database §4.6; ADR 0012, 0023, 0035 / — |
| API contract | `docs/openapi/openapi.json` (repo tự sinh) |
| External status | — |

## 1. What the ticket does

Quản lý shop (và Admin) xem danh sách, chi tiết đơn trên Back-office; xác nhận (T6), đưa vào Đang đóng gói (T8), từng đơn hoặc hàng loạt; huỷ đơn COD ở Chờ xác nhận, Đã xác nhận, Đang đóng gói (T7, T9) với lý do bắt buộc. Huỷ trả Hàng chờ xuất về Tồn kho kèm movement và trả lượt Voucher đúng một lần. Mỗi thao tác ghi lịch sử trạng thái và audit. Đơn COD dừng ở `PACKING` tới Ticket 33 (Bàn giao). Mọi thứ do `checkout` (chủ bảng `orders`) làm; họ tên người thực hiện lấy qua `UserProfileService`.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Danh sách đơn: lọc trạng thái, phương thức thanh toán, khoảng ngày; tìm Mã đơn hoặc SĐT; lọc `customerId`; cột đã chốt; Quyền `OPERATIONS_ORDER_VIEW` | local | — | `GET /admin/orders` phân trang trong DB, mới nhất trước | checkout admin | — |
| AC02 | Chi tiết đơn với các field đã chốt và `allowedActions[]` do Backend tính theo trạng thái và Quyền người gọi | local | — | `GET /admin/orders/:id`; lịch sử có tên người thực hiện | checkout admin | — |
| AC03 | Staff chuyển Chờ xác nhận → Đã xác nhận → Đang đóng gói, từng đơn hoặc hàng loạt; hàng loạt là một request trả kết quả từng đơn | local | — | `POST /admin/orders/:id/confirm`, `/:id/start-packing`; bulk `POST /admin/orders/confirm`, `/start-packing` | checkout admin | — |
| AC04 | Chi tiết đơn COD hiện số đơn Hoàn hàng trước đây của cùng SĐT; không chặn xác nhận | local | — | `previousReturnedToSenderCount` (COUNT đơn khác `RETURNED_TO_SENDER` cùng `contact_phone`) | checkout admin | — |
| AC05 | Huỷ đơn COD ở Chờ xác nhận, Đã xác nhận, Đang đóng gói, lý do bắt buộc: trả Hàng chờ xuất về Tồn kho kèm movement, trả lượt Voucher, huỷ khoản thu COD | local | — | `POST /admin/orders/:id/cancel` `{ reason }`; T7/T9 actor STAFF; `returnAwaitingDispatch`, `releaseUsage` | checkout, inventory, voucher | — |
| AC06 | Mỗi thao tác ghi audit gồm người thực hiện và giá trị trước/sau | local | — | `audit_logs` cùng transaction + dòng `order_status_histories` | checkout | — |
| AC07 | Thao tác lặp hoặc đồng thời không chuyển trạng thái hai lần, không trả tồn/lượt Voucher hai lần | local | — | Khoá Order `FOR UPDATE` → bảng chuyển → `UPDATE … WHERE status = :from` (như Ticket 30) | checkout | — |
| AC08 | Quyền `OPERATIONS_ORDER_VIEW` (xem) và `OPERATIONS_ORDER_MANAGE` (xác nhận, đóng gói, huỷ); Quản lý shop có cả hai | local | — | enum + `STAFF_PERMISSIONS`; Admin tự có | security | — |

To code: AC01–AC08. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /admin/orders` | new | query `page, limit, status?, paymentMethod?, from?` (gồm) `to?` (không gồm) `q?, customerId?` → `{ data: [{ id, orderNumber, placedAt, contactName, contactPhone, total, status, paymentMethod }], meta }` | AC01 |
| `GET /admin/orders/:id` | new | chi tiết: đơn, `customerId`, liên hệ, giao hàng, `items[]` (bản chụp giá, `voucherDiscount`), tiền, `voucherCode`, `statusHistory[]` `{ fromStatus, toStatus, transition, actorType, actorName, reason, createdAt }`, `allowedActions[]`, `previousReturnedToSenderCount` | AC02, AC04 |
| `POST /admin/orders/:id/confirm` · `/:id/start-packing` | new | không body → chi tiết đơn | AC03 |
| `POST /admin/orders/confirm` · `/start-packing` | new | `{ orderIds: uuid[] }` (1–100, không trùng) → `{ results: [{ orderId, ok, status?, error? }] }` | AC03 |
| `POST /admin/orders/:id/cancel` | new | `{ reason }` (1–500 ký tự sau trim) → chi tiết đơn | AC05 |

New errors to handle: `400` id không phải UUID, body sai; `401`/`403` thiếu đăng nhập hoặc Quyền; `404 Order not found`; `409` `code: invalid_transition` khi trạng thái hoặc phương thức thanh toán không cho chuyển.

## 4. Screens / modules

- `checkout/admin/` (controller, DTO, mapper); service đọc, service chuyển trạng thái, repository của Staff.
- `order-transitions.ts`: thêm T6, T8, T7 (STAFF), T9 cho COD. `inventory.returnAwaitingDispatch` thêm `actorUserId` tuỳ chọn.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC02 | Ticket bảo thêm `UserProfileService`, nhưng Ticket 51 đã thêm và export | Thêm mới / dùng lại | Dùng lại `fullNamesOf`; `checkout` import thẳng `UserProfileModule` | Dùng lại, import thẳng | code `user-profile.service.ts`; 01-system §8 `ordering --> user-profile`; ticket 101 | no |
| Q2 | AC03 | Hàng loạt chỉ cho xác nhận hay cả đóng gói | Chỉ T6 / T6 và T8 | Cả hai: phạm vi ghi "Chờ xác nhận → Đã xác nhận → Đang đóng gói, từng đơn hoặc hàng loạt" | T6 và T8 | ticket §Phạm vi dòng 3 | no |
| Q3 | AC03, AC05 | Chuyển của Staff có áp cho đơn online không | Mọi đơn / chỉ COD | Chỉ COD; đơn online trả 409 `invalid_transition` tới Ticket 29/33 | Chỉ COD | ticket tiêu đề, §Ngoài phạm vi (huỷ online) | no |
| Q4 | AC05 | Guard T9 "không có Vận đơn đang được tạo" | Thêm / bỏ | Bỏ: chưa có Vận đơn; Ticket 33 thêm | Bỏ | ticket §Ngoài phạm vi | no |
| Q5 | AC05 | Huỷ khoản thu COD khi chưa có `cod_collections` | Tạo bảng / không làm gì | Không làm gì, ghi report như Ticket 30 | Không làm gì | default: sibling answer, Ticket 30 Q7; 11-database §5 | no |
| Q6 | AC05 | Movement `CANCEL_RESTOCK` khi Staff huỷ ghi người thực hiện không | `null` / id Staff | id Staff qua tham số tuỳ chọn, mặc định `null` giữ hành vi Ticket 30 | id Staff | BR-INV-09 (người thực hiện) | no |
| Q7 | AC01 | `q` khớp thế nào | Chứa / khớp đúng | Khớp đúng Mã đơn (in hoa) hoặc `contact_phone` sau trim; dùng index sẵn có | Khớp đúng | default: narrowest; BR-ORD-03; checkout-input chỉ trim SĐT | no |
| Q8 | AC01 | Khoảng ngày | tên, biên | `from` (gồm) và `to` (không gồm), date-time, theo `placed_at` | `from`/`to` | default: sibling answer, `inventory-movements.dto.ts` | no |
| Q9 | AC02 | Giá trị và điều kiện `allowedActions[]` | — | `CONFIRM`, `START_PACKING`, `CANCEL` theo bảng chuyển STAFF; rỗng khi thiếu `OPERATIONS_ORDER_MANAGE` | Như đề xuất | ticket §Phạm vi dòng 2; ordering.md §3 | no |
| Q10 | AC02, AC03, AC05 | `:id` là gì, sai định dạng trả gì | Mã đơn / UUID | UUID đơn, `ParseUUIDPipe` → 400 | UUID, 400 | ordering.md §4 `/admin/orders/:id`; Ticket 51 chốt 400 | no |
| Q11 | AC04 | Partial index `RETURNED_TO_SENDER` chưa có | Migration / index sẵn có | Dùng `orders_contact_phone_idx`; không migration; đơn online trả `null` | Không migration | default: narrowest; 11-database §4.6 | no |
| Q12 | AC06 | Dạng audit | — | `order.confirm`, `order.start-packing`, `order.cancel`; entity `order`; before/after `{ status }`; `reason` | Như đề xuất | ordering.md §5.4 (`order.contact-update`) | no |
| Q13 | AC03, AC07 | Bulk: một đơn lỗi, id trùng, giới hạn | — | Mỗi đơn một transaction; lỗi riêng `{ status, code, message }`; id trùng hoặc > 100 → 400 | Như đề xuất | ticket §Quyết định (xác nhận hàng loạt) | no |
| Q14 | AC02 | Lịch sử đơn mới đặt chưa có dòng T2 | Bổ sung / giữ | Giữ: chỉ hiện dòng đã ghi; đặt đơn không ghi T2 | Giữ | default: narrowest; code `place-cod-order` không ghi history | no |
| Q15 | — | Mode và delivery target | — | full (endpoint mới); `pr` | full, pr | SKILL.md Mode; Delivery target mặc định | no |

New glossary terms: none.
