# 33-staff-order-operations: Nghiệp vụ Staff xử lý đơn — Spec

|  |  |
| --- | --- |
| Ticket | [33](../../../docs/supporting/plan/tasks/todo/33-staff-order-operations.md) |
| Linked docs | business/05 §3 (T13, T14), §4.4, §4.7, §4.8; BR-ORD-10/11, BR-SHP-08, BR-VCH-07/08; US-601 AC2, US-609, US-610; `ordering.md` §3–5, §8; `fulfillment.md` §3, §6; 11-database §4.6 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | GHN: huỷ Vận đơn đã có adapter (Ticket 32), kiểm bằng adapter giả |

## 1. What the ticket does

Quản lý shop (và Admin) lọc đơn theo loại Cờ và gỡ Cờ; huỷ đơn COD đang giao khi Vận đơn gặp sự cố (T14), xác nhận hàng chưa rời Kho hay mất/hư; sửa họ tên, SĐT, địa chỉ chi tiết trước khi có Vận đơn. Worker chuyển đơn Đã giao đủ 7 × 24 giờ sang Hoàn tất (T13) và ghi thời điểm chốt Doanh thu.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Danh sách đơn lọc thêm theo từng loại Cờ; Staff gỡ Cờ khi xử lý xong | local | — | query `flag`; `openFlags` ở chi tiết; route gỡ (Q1–Q3) | checkout admin | — |
| AC02 | Mọi thao tác mới ghi audit với người thực hiện và giá trị trước/sau | local | — | `order.flag-resolve`, `order.cancel`, `order.contact-update` cùng giao dịch | checkout | — |
| AC03 | Huỷ vận đơn gặp sự cố xác nhận hàng chưa rời kho hay mất/hư; đơn COD ở T14 gọi `payments.cancelCodReceivable` cùng giao dịch; đơn online thuộc 106 | local | GHN huỷ Vận đơn | T14 (Q4–Q8) | checkout, worker | — |
| AC04 | Đơn đã giao chuyển Hoàn tất sau 7 ngày chỉ khi không còn Đổi trả mở; thời điểm chốt ghi Doanh thu | local | — | job mỗi giờ, `completed_at` (Q9–Q11) | checkout worker | — |
| AC05 | Chi tiết đơn COD có `previousReturnedToSenderCount`, đếm bằng partial index; không chặn xác nhận | local | — | trường đã có (Ticket 53); thêm partial index | prisma | — |
| AC06 | `PATCH /admin/orders/:id/contact` sửa họ tên, SĐT, địa chỉ chi tiết khi `PLACED`/`CONFIRMED`/`PACKING` và `hasShipmentInProgress` là `false`; ngoài ra 409, không đổi gì; tỉnh, phường, dòng, tiền không có trong DTO | local | — | route, service, `fulfillment.hasShipmentInProgress` (Q12–Q14) | checkout, fulfillment | — |
| AC07 | Đơn đặt bằng số A, sửa sang số B: lượt dùng Voucher vẫn đếm theo số A | local | — | không đổi code `voucher`; test | checkout | — |
| AC08 | Mỗi lần sửa ghi một dòng `audit_logs` `order.contact-update` với giá trị cũ và mới của trường đổi | local | — | cùng giao dịch với lần sửa (Q14) | checkout | — |

To code: AC01–AC08. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /admin/orders` | changed | query `flag?` (loại Cờ): đơn có Cờ loại đó chưa gỡ | AC01 |
| `GET /admin/orders/:id` | changed | thêm `openFlags[]` `{ id, type, details, createdAt }`, `goodsAtCancel`; `CANCEL` ở `SHIPPING` khi có Cờ sự cố | AC01, AC03 |
| `POST /admin/orders/:id/flags/:flagId/resolve` | new | không body → 200 chi tiết đơn | AC01 |
| `POST /admin/orders/:id/cancel` | changed | body thêm `goods?`: `NOT_LEFT_WAREHOUSE` / `LOST_OR_DAMAGED` | AC03 |
| `PATCH /admin/orders/:id/contact` | new | `{ contactName?, contactPhone?, shippingAddress? }` → 200 chi tiết đơn | AC06 |

New errors to handle: gỡ Cờ 404 (đơn, Cờ), 409 `flag_already_resolved`; T14 400 khi thiếu hoặc thừa `goods`, 409 `invalid_transition` khi không có Cờ sự cố (giữ mã cũ); sửa liên hệ 400 (body rỗng, trường lạ), 404, 409 `contact_not_editable` / `shipment_in_progress`; mọi route 401, 403.

## 4. Screens / modules

- `checkout`: bảng chuyển thêm T13, T14; service gỡ Cờ, sửa liên hệ; worker: job T13, consumer huỷ Vận đơn.
- `fulfillment`: `hasShipmentInProgress`; `cancelShipment` không gọi GHN lần nữa khi Vận đơn đã huỷ.
- `prisma`: `orders.completed_at`, `orders.goods_at_cancel`, index T13 và partial index BR-ORD-11.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Lọc một hay nhiều loại | một; nhiều | một | `flag` một loại, chỉ Cờ chưa gỡ | US-601 AC2 "theo từng loại" | no |
| Q2 | AC01 | Chi tiết hiện Cờ nào | mở; tất cả | mở | `openFlags` cũ nhất trước, kèm `details` (không có PII) | default: narrowest; US-603 AC2 | no |
| Q3 | AC01 | Gỡ lần hai | 200; 409 | 409 | 409 `flag_already_resolved`, audit đúng một lần | default: sibling 53 (thao tác lặp 409) | no |
| Q4 | AC03 | Điều kiện "sự cố" | Cờ mở; trạng thái Vận đơn | Cờ mở | T14 chỉ khi có Cờ `SHIPMENT_EXCEPTION` chưa gỡ | US-609 AC4; business/05 §4.7 | no |
| Q5 | AC03 | Lưu lựa chọn ở đâu | cột; audit | cột | `orders.goods_at_cancel`, null ngoài T14; Ticket 34 đọc để nhập lại | US-607 AC2; business/05 §4.7.4 | no |
| Q6 | AC03 | Cờ sự cố sau T14 | tự gỡ; để mở | tự gỡ | T14 gỡ Cờ sự cố trong cùng giao dịch, người gỡ = Staff | ordering.md §7 (gỡ cờ **hoặc** T14) | no |
| Q7 | AC03 | Huỷ Vận đơn ở GHN | trong request; outbox | outbox | sự kiện `ordering.order-cancelled` (T14), worker gọi `cancelShipment` | fulfillment.md §3, §6; 04-data-flows §10 | no |
| Q8 | AC03 | Tồn kho, lượt Voucher ở T14 | — | không đổi | không cộng tồn, không trả lượt | BR-VCH-08; business/05 T14 | no |
| Q9 | AC04 | Chưa có bảng `returns` | chờ 34; làm T13 | làm T13 | chưa thể có Đổi trả mở; 34 thêm guard `hasOpen` cùng bảng | traceability Mục 4.4 (Ticket 34) | no |
| Q10 | AC04 | Ghi thời điểm chốt | cột; lịch sử | cột | `orders.completed_at` = giờ job chuyển; kèm lịch sử T13 `SYSTEM` | 11-database §4.6; BR-REV-01 | no |
| Q11 | AC04 | Đơn nào, tần suất | COD; COD+ONLINE | COD+ONLINE | như T10–T12; mỗi giờ; `delivered_at` null thì bỏ qua | ordering.md §8; sibling 128 Q8 | no |
| Q12 | AC06 | Tên trường | thiết kế; schema | schema | `contactName`, `contactPhone`, `shippingAddress`; `orders` không có người nhận riêng | code `schema.prisma`; BR-ORD-10.1 | no |
| Q13 | AC06 | Đơn online | COD; mọi đơn | mọi đơn | mọi phương thức thanh toán | BR-ORD-10.1 không phân biệt | no |
| Q14 | AC06, AC08 | Body rỗng, giá trị như cũ | — | 400; không ghi | body rỗng 400; giá trị không đổi: 200, không ghi, không audit | AC08 "giá trị cũ và mới của trường đổi" | no |
| Q15 | — | Staff xác nhận, đóng gói đơn online | làm; không | không | ngoài AC của ticket; đơn online chưa đặt được trước Ticket 29 | ticket §Yêu cầu; map quyết định 20 | no |
| Q16 | — | Mode, delivery target | — | full, pr | full (endpoint mới, migration); pr | SKILL.md Mode; auto-dev | no |

| Q17 | AC03 | GHN đã báo giao/hoàn nhưng chưa áp dụng | huỷ; chờ | chờ | T14 trả 409 `invalid_transition`; worker áp dụng T11/T12 | review P1; business/05 §4.2 | no |
| Q18 | AC03 | GHN không cho huỷ Vận đơn | log; Cờ | Cờ | Cờ sự cố mới `details.reason = ghn_cancel_refused` | review P2; business/05 §4.5.2 | no |

New glossary terms: none.

## 7. Source change history

—
