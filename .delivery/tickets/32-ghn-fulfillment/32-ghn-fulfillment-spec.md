# 32-ghn-fulfillment: Vận đơn GHN và đối soát giao hàng — Spec

|  |  |
| --- | --- |
| Ticket | [32](../../../docs/supporting/plan/tasks/todo/32-ghn-fulfillment.md) |
| Linked docs | `modules/fulfillment.md`; `modules/ordering.md` §3; `11-database.md` §4.6, §4.9; `04-data-flows.md` §9.3, §10, §12; business/05 T9–T12, §4.2, §4.5, §4.7; map COD 16–19 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra); GHN: `.delivery/32-ghn-fulfillment/sources/research.md` |
| External status | GHN sandbox chưa có token: test với server giả, nghiệm thu sandbox trước go-live |

## 1. What the ticket does

Quản lý shop bàn giao đơn COD Đang đóng gói; worker tạo Vận đơn GHN, rồi webhook và polling 15 phút đưa đơn tới Đang giao, Đã giao hoặc Hoàn hàng. Lỗi tạo và sự cố thành Cờ trên đơn. Admin sửa ánh xạ phường/xã sang danh mục 2 cấp của GHN. Phí ship GHN thuộc Ticket 128. Giao lần đầu.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Tạo bảng `order_flags` (thuộc `ordering`) | local | — | bảng, enum, repository trong `checkout` | prisma, checkout | — |
| AC02 | Bàn giao tạo Vận đơn GHN nền; thất bại giữ đơn ở ĐANG ĐÓNG GÓI và gắn Cờ vận đơn | local | GHN tạo đơn | route hand-over, outbox, consumer, T10, chặn T9 (Q5, Q6) | checkout, fulfillment | — |
| AC03 | Thử lại bàn giao dùng lại Vận đơn đã tạo thay vì tạo vận đơn trùng | local | GHN trả mã cũ theo `client_order_code` | một `shipments` mỗi đơn | fulfillment | — |
| AC04 | Webhook và polling chỉ áp dụng chuyển trạng thái hợp lệ, deduplicate theo sự kiện, bỏ qua mâu thuẫn/lặp | local | GHN gửi webhook | inbox `shipment_events` (Q7, Q8) | fulfillment | — |
| AC05 | Polling GHN mỗi 15 phút dự phòng, retry có backoff và cảnh báo kỹ thuật sau lỗi kéo dài | local | GHN detail | job worker, số liệu `/metrics` | fulfillment | — |
| AC06 | Mất/hư/sự cố/tự huỷ được gắn Cờ; đơn không kẹt ở ĐANG GIAO | local | — | Cờ `shipment_exception` (Q9) | checkout | — |
| AC07 | T11 gọi `payments.markCodCollected`, T12 gọi `payments.cancelCodReceivable` trong cùng giao dịch | local | — | consumer của `checkout` | checkout | — |
| AC08 | Admin xem phường/xã chưa ánh xạ cùng số đơn có Cờ do thiếu ánh xạ, và cập nhật ánh xạ | local | — | hai route Admin, lệnh đồng bộ theo tên (Q1) | fulfillment, checkout | — |
| AC09 | Ghi người xác nhận ánh xạ; đơn có Cờ tiếp tục xử lý được sau khi ánh xạ hợp lệ | local | — | `verified_by`; bàn giao lại | fulfillment | — |
| AC10 | Kiểm thử quyền Admin-only, danh sách phường chưa ánh xạ, cập nhật ánh xạ và xử lý Cờ liên quan | local | — | e2e | test | — |

To code: AC01–AC10. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /admin/orders/:id/hand-over` | new | 200 chi tiết đơn; 409 `invalid_transition` hoặc `shipment_in_progress`; 503 khi thiếu cấu hình GHN | AC02, AC03 |
| `POST /admin/orders/:id/cancel` | changed | 409 `shipment_in_progress` khi Vận đơn đang tạo | AC02 |
| `POST /webhooks/ghn` | new | 200; 401 sai secret; 503 chưa cấu hình | AC04 |
| `GET /admin/shipments?orderId=` | new | trạng thái, mã GHN, lỗi cuối | AC02 |
| `GET /admin/ghn-ward-mappings?unmapped=true` | new | phường/xã + `flaggedOrderCount`, phân trang | AC08 |
| `PUT /admin/ghn-ward-mappings/:wardCode` | new | `ghnProvinceId`, `ghnProvinceName`, `ghnWardId`, `ghnWardName` | AC08, AC09 |

New errors to handle: mã lỗi mới `shipment_in_progress` (hợp đồng, ADR 0025).

## 4. Screens / modules

- `fulfillment`: `shipments`, `shipment_events`, `ghn_ward_mappings`, client GHN sau port, consumer và job trong worker. Không gọi module nghiệp vụ nào.
- `checkout`: `order_flags`, hand-over, T10–T12 qua consumer sự kiện của `fulfillment`.
- `inventory`: hàm xoá Hàng chờ xuất ở T10 (BR-INV-10).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC08, AC09 | GHN đã nhận địa chỉ 2 cấp | giữ bảng bỏ quận; bỏ bảng; giữ 3 cấp | giữ bảng, bỏ quận | Giữ `ghn_ward_mappings` với ID và tên 2 cấp của GHN; đồng bộ khớp theo tên | user 2026-12-24 | no |
| Q2 | AC02–AC05 | Kiểm thử với GHN | server giả; sandbox | server giả | Server giả theo tài liệu; nghiệm thu sandbox trước go-live, ghi rõ trong PR | user 2026-12-24 | no |
| Q3 | AC02 | Phí ship GHN (BR-SHP-01, 02) thuộc 32? | tách; gộp | tách | Ticket 128, chờ 32 | user 2026-12-24 | no |
| Q4 | AC02, AC06, AC07 | `fulfillment` báo `ordering` bằng gì | gọi interface; outbox | outbox | Sự kiện outbox; `checkout` đăng ký consumer trong worker | module-architecture-conventions §7 | no |
| Q5 | AC02 | Route bàn giao thuộc 32 hay 33 | — | một đơn ở 32, hàng loạt ở 33 | Như đề xuất: không có route thì không test được AC02 | traceability BR-SHP-05, mục 4.5 (Task 32) | no |
| Q6 | AC02 | T9 khi Vận đơn đang tạo | — | từ chối 409 | Từ chối khi `creating`, `creation_unknown` | business/05 §4.5 | no |
| Q7 | AC04 | Xác minh nguồn webhook | header bí mật; IP | header bí mật | `GHN_WEBHOOK_SECRET` trong header tuỳ chỉnh, so sánh hằng thời gian | tài liệu GHN không có chữ ký hay IP | no |
| Q8 | AC04 | Trạng thái nào là T12 | `return`; `returned` | `return` trở đi | `return*` → T12; `waiting_to_return`, `delivery_fail` không đổi đơn | fulfillment.md §5.2 | no |
| Q9 | AC06 | Danh sách "sự cố" | — | exception, lost, damage, scrap, cancel | Như đề xuất; `cancel` chỉ khi hệ thống không yêu cầu | BR-SHP-08; trạng thái cuối của GHN | no |
| Q10 | AC02 | Người nhận được xem hàng không (`required_note`) | 3 giá trị GHN | cho xem, không cho thử | CHOXEMHANGKHONGTHU: cho xem, không cho thử; đổi được bằng biến môi trường | user 2026-12-24 | no |

New glossary terms: none.

## 7. Source change history

—
