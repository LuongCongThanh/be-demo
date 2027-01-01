# 34-returns-refunds: Hoàn hàng, Đổi trả và Hoàn tiền — Spec

|  |  |
| --- | --- |
| Ticket | [34](../../../docs/supporting/plan/tasks/todo/34-returns-refunds.md) |
| Linked docs | BR-RET-01..10, BR-REF-01..06, BR-INV-08; business/05 §4.4, §4.7; US-604..608; `refunds-returns.md`; 11-database §4.8; ADR 0006, 0012, 0017, 0018 |
| API contract | `docs/openapi/openapi.json`  |
| External status | — |

## 1. What the ticket does

Quản lý shop ghi nhận Đổi trả của đơn Đã giao trong 7 × 24 giờ, xác nhận hàng về Kho, quyết định theo từng dòng, rồi ghi nhận Hoàn tiền làm tay (Cổng hoặc chuyển khoản cho đơn COD). Hệ thống tính tiền lũy kế, không hoàn quá số đã nhận, không nhập kho hai lần, giữ đơn chưa Hoàn tất khi còn Đổi trả mở. Đơn Hoàn hàng và T14 chưa rời Kho có danh sách chờ nhập lại.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Chỉ tạo Đổi trả cho đơn Đã giao trong 7×24 giờ, `requested_at` do server đặt; đơn chưa giao, quá hạn, không còn dòng đủ điều kiện bị từ chối | local | — | `POST /admin/orders/:id/returns` (Q1, Q2) | returns-refunds | — |
| AC02 | `reason` bắt buộc; dòng giảm trên 50% không chọn được với `changed_mind`, được với hai lý do còn lại | local | — | kiểm khi tạo | returns-refunds | — |
| AC03 | `PATCH /admin/returns/:id/reason` khi `recorded`/`received`; sang `changed_mind` có dòng giảm trên 50% trả 409; audit `return.reason-update`; không có cột ai chịu phí ship | local | — | route; phí suy từ lý do (Q3) | returns-refunds | — |
| AC04 | Vòng đời `recorded → received → accepted/rejected`, không đổi trạng thái Order, không bỏ bước, không đi ngược | local | — | đổi trạng thái có điều kiện | returns-refunds | — |
| AC05 | Ghi nhận nhận hàng riêng; sau đó quyết định theo dòng: số chấp nhận không vượt số gửi trả, phải chọn nhập lại hoặc không | local | — | `receive`, `decide` (Q4) | returns-refunds | — |
| AC06 | Chỉ nhập kho phần được chấp nhận có chọn nhập lại; phần từ chối không nhập kho, gửi lại Buyer theo quy trình Staff | local | — | `RETURN_RESTOCK`; ghi chú | inventory | — |
| AC07 | Không dòng nào được chấp nhận → Từ chối, không Hoàn tiền; có thì tiền hoàn theo phần thực trả sau phân bổ Voucher, làm tròn lũy kế | local | — | `F(k+n) − F(k)` | returns-refunds | — |
| AC08 | Số hoàn bằng 0 vẫn nhập kho nhưng không tạo Hoàn tiền 0đ; lớn hơn 0 thì yêu cầu còn mở tới khi ghi nhận Hoàn tiền | local | — | `hasOpen` | returns-refunds | — |
| AC09 | Ghi nhận Hoàn tiền yêu cầu mã giao dịch và ngày hoàn; tổng Hoàn tiền không vượt số thực nhận; trùng không tạo thêm | local | — | `refunds`, khoá nguồn tiền (Q5–Q8) | returns-refunds, payment | — |
| AC10 | COD: `bankTransferRef`, `receivingAccountLast4` đúng 4 số, không nhận số tài khoản đầy đủ; CHECK; không vượt `cod_collections.amount`; đơn COD huỷ trước khi giao không có Hoàn tiền | local | — | `record` theo nguồn tiền | returns-refunds | — |
| AC11 | "Đổi" size/màu không tạo đơn thay thế: ghi nhận Đổi trả, Người mua tự đặt đơn mới | local | — | không có API đổi; test | returns-refunds | — |
| AC12 | Đơn `DELIVERED` không sang `COMPLETED` khi còn Đổi trả mở, kể cả quá 7 ngày | local | — | guard trong `OrderCompletionService.complete` (Q9) | checkout worker | — |
| AC13 | Danh sách chờ nhập lại Kho gồm đơn T14 có `goods_at_cancel = NOT_LEFT_WAREHOUSE` | local | — | lọc danh sách, xác nhận nhập lại (Q10, Q11) | checkout | — |

To code: AC01–AC13. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /admin/orders/:id/returns` | new | `{ reason, channel, items[{ orderItemId, quantity }] }` → 201 Đổi trả | AC01, AC02 |
| `GET /admin/orders/:id/returns` | new | Đổi trả của đơn, mới nhất trước, kèm dòng và Hoàn tiền (Q12) | AC04 |
| `PATCH /admin/returns/:id/reason` | new | `{ reason }` | AC03 |
| `POST /admin/returns/:id/receive` | new | không body | AC05 |
| `POST /admin/returns/:id/decide` | new | `{ items[{ returnItemId, quantityAccepted, restock }] }`, đủ mọi dòng | AC05–AC08 |
| `PATCH /admin/returns/:id/notes` | new | `{ notes }` | AC06 |
| `GET /admin/refunds` | new | lọc `status`, `reason`; phân trang; kèm Cổng và mã giao dịch gốc | AC09 |
| `POST /admin/refunds/:id/record` | new | online `{ gatewayRefundRef, refundedAt }`; COD `{ bankTransferRef, receivingAccountLast4, refundedAt }` | AC09, AC10 |
| `GET /admin/orders` | changed | lọc `awaitingRestock=true` | AC13 |
| `GET /admin/orders/:id` | changed | `items[].id`, `restockedAt`, `awaitingRestock` | AC01, AC13 |
| `POST /admin/orders/:id/restock` | new | không body → chi tiết đơn | AC13 |

New errors to handle: mọi route 400, 401, 403; 404 đơn, Đổi trả, Hoàn tiền lạ; 409 `return_not_allowed` (chưa giao, quá hạn), `return_quantity_exceeded`, `return_reason_not_allowed`, `invalid_transition`, `refund_exceeds_received`, `refund_already_recorded`, `restock_not_awaited`, `shipment_exception_open`.

## 4. Screens / modules

- `returns-refunds` (mới): bảng `refunds`, `returns`, `return_items`; đọc đơn qua Port `OrderDirectory`.
- `payment`: khoá và trả nguồn tiền đã nhận. `inventory`: `restockReturned`. `checkout`: guard T13, nhập lại đơn, class công khai `CheckoutService`.

## 5. Questions and decisions

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Đúng mốc 7 × 24 giờ | được; không | được | `now <= delivered_at + 7×24h`; `now` lấy lúc nhận request; thiếu `delivered_at` thì từ chối | traceability BR-RET-01 | no |
| Q2 | AC01 | Số lượng còn trả được | trừ đã chấp nhận; trừ cả đang mở | cả hai | số đặt − đã chấp nhận − đang ở yêu cầu mở khác; phần bị từ chối trả lại được | 11-database §4.8 (tổng ≤ quantity) | no |
| Q3 | AC03 | Ai chịu phí ship | cột; suy ra | suy ra | trường `returnShippingPaidBy` tính từ lý do, không lưu | BR-RET-06; refunds-returns.md §5.1 | no |
| Q4 | AC05 | Lý do `defective` có cấm nhập lại | cấm; Staff chọn | Staff chọn | `restock` bắt buộc mỗi dòng, không ràng theo lý do | BR-RET-10.3, BR-RET-08 | no |
| Q5 | AC09 | Đơn online có nhiều Thanh toán | — | — | gắn Thanh toán `SUCCEEDED` sớm nhất | BR-REF-01, BR-PAY-05 | no |
| Q6 | AC09 | Hàm Hoàn tiền chưa có nơi gọi (29, 106) | chờ; làm | làm | `requestFullRefund`, `requestPaymentRefund`; test bằng `payments` seed | traceability BR-REF-01, 05; ticket | no |
| Q7 | AC09 | UK `NULLS NOT DISTINCT` chặn nhầm | giữ; partial | partial | hai UK partial theo cột nguồn tiền khác null | đơn online có `cod_collection_id` null trùng nhau | no |
| Q8 | AC09 | Phát sự kiện `refunds.*` | phát; chờ 35 | chờ 35 | không phát: outbox coi sự kiện chưa có consumer là lỗi | `outbox-processor.service.ts`; sibling 33 | no |
| Q9 | AC12 | `checkout` ↔ `returns-refunds` thành vòng | Port; import | Port | `checkout` gọi `hasOpen`; `returns-refunds` đọc đơn qua Port ghép ở composition root | ADR 0026, 0035 (mẫu có sẵn) | no |
| Q10 | AC13 | Biết đơn đã nhập lại | cột; đọc movement | cột | `orders.restocked_at`; cộng tồn một lần; lần sau 409 | US-607 AC2; sibling 33 Q3 | no |
| Q11 | AC13 | Chỉ danh sách hay cả xác nhận | — | cả hai | thêm route xác nhận, movement `RETURN_TO_SENDER`, cho T12 và T14 | US-607; traceability BR-INV-08; ordering.md §3 | no |
| Q12 | AC04 | Thiết kế không có route đọc Đổi trả | thêm; không | thêm | `GET /admin/orders/:id/returns`, Staff tìm lại yêu cầu | default: narrowest | no |
| Q13 | AC09 | Quyền | dùng quyền đơn; quyền riêng | riêng | `OPERATIONS_RETURN_*`, `OPERATIONS_REFUND_*` cho Staff và Admin | business/02 §3.2 (hai dòng riêng) | no |
| Q14 | AC09 | Ngày hoàn | — | — | `refundedAt` không ở tương lai, sai thì 400 | default: validation | no |
| Q16 | AC13 | GHN không cho huỷ Vận đơn của đơn T14 | nhập lại; chặn | chặn | còn Cờ sự cố mở thì 409 `shipment_exception_open`; Staff gỡ Cờ rồi nhập lại | review P1; business/05 §4.7.4 | no |
| Q15 | — | Mode, delivery target | — | full, pr | full; pr | SKILL.md Mode; auto-dev | no |

New glossary terms: none.

## 7. Source change history

—
