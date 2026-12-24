# 128-ghn-status-reconciliation: Webhook GHN, Đối soát và trạng thái giao hàng — Spec

|  |  |
| --- | --- |
| Ticket | [128](../../../docs/supporting/plan/tasks/done/128-ghn-status-reconciliation.md) |
| Linked docs | `fulfillment.md` §4–§7; `ordering.md` §3; `payments.md` §3; `11-database.md` §4.9; business/05 §4.2, §4.7; `04-data-flows.md` §9.3; `sources/research*.md` |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | GHN: API công khai; chưa thử sandbox (không có token) |

## 1. What the ticket does

GHN báo trạng thái Vận đơn qua webhook; Đối soát mỗi 15 phút hỏi lại GHN để bù sự kiện bị mất. `fulfillment` lưu sự kiện vào `shipment_events`; worker `checkout` áp dụng: T11 Đã giao, T12 Hoàn về người gửi, hoặc Cờ sự cố, kèm Khoản thu COD trong cùng giao dịch. Đối soát chốt Vận đơn `creation_unknown` của Ticket 32.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Tạo bảng `shipment_events` (thuộc `fulfillment`) | local | — | model, migration (Q9, Q20) | prisma | — |
| AC02 | Webhook và polling chỉ áp dụng chuyển trạng thái hợp lệ, deduplicate theo sự kiện, bỏ qua mâu thuẫn/lặp | local + external | GHN gửi webhook | lưu, ánh xạ, áp dụng, thử lại (Q1, Q3–Q5, Q10, Q11, Q15) | fulfillment, checkout worker | — |
| AC03 | Polling GHN mỗi 15 phút làm dự phòng, retry có backoff, cảnh báo sau lỗi kéo dài; chốt Vận đơn `creation_unknown` | local + external | GHN trả trạng thái | job, adapter detail (Q2, Q12, Q16, Q17) | fulfillment, checkout worker | — |
| AC04 | Sự kiện mất/hư/sự cố/tự huỷ được gắn Cờ; đơn không kẹt ở ĐANG GIAO | local | — | Cờ `shipment_exception`, đơn giữ `SHIPPING` cho T14 (Q1, Q13, Q14) | checkout | — |
| AC05 | COD T11 gọi `markCodCollected`, COD T12 gọi `cancelCodReceivable` trong cùng giao dịch; Hoàn tiền online ở T12 thuộc 106 | local | — | T11/T12 SYSTEM, `delivered_at` (Q8, Q9, Q18) | checkout, payment | — |
| AC06 | Webhook xác thực secret header `GHN_WEBHOOK_SECRET`, so sánh constant-time, sai trả 401; ghi 12-configuration | local | GHN gửi custom header | guard, cấu hình (Q6, Q7) | fulfillment | — |

To code: AC01–AC06. External: GHN webhook và API tra cứu (kiểm bằng adapter giả; `real-api` tắt).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /webhooks/ghn` | new | header `X-GHN-Webhook-Secret`; body GHN (`OrderCode`, `ClientOrderCode`, `Status`, `Time`, …); 200; 400 thiếu trường; 401 | AC02, AC06 |
| GHN `GET /shiip/public-api/v2/shipping-order/detail` | external | `order_code` → `status`, `updated_date` | AC03 |
| GHN `GET /shiip/public-api/v2/shipping-order/detail-by-client-code` | external | `client_order_code` = Mã đơn; 400 = không tồn tại | AC03 |

New errors to handle: GHN tra cứu 400/403 → không thử dồn, cảnh báo; timeout/5xx/429 → backoff (Q12).

## 4. Screens / modules

- `fulfillment`: bảng `shipment_events`, controller webhook, port GHN thêm tra cứu, ánh xạ `ghn_status`, Đối soát ghi sự kiện, cột backoff Đối soát trên `shipments`.
- `checkout` (worker): job áp dụng sự kiện và job Đối soát; T10 cho `creation_unknown` đã tạo, T11, T12, Cờ, gọi `payment`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC02, AC04 | Ánh xạ 23 mã GHN | như đề xuất; chỉ returned; trừ return_fail | như đề xuất | delivered→T11; return*→T12 (một lần); exception/lost/damage/scrap, cancel không do hệ thống→Cờ; còn lại chỉ Vận đơn | user 2026-12-24 | no |
| Q2 | AC03 | Chốt `creation_unknown` | ngưỡng 24h; thất bại ngay; chỉ khi thấy | ngưỡng 24h | thấy→created + T10; 400 và chờ ≥ 24h→`creation_failed` + Cờ `shipment_creation_failed`; còn lại chờ | user 2026-12-24 | no |
| Q3 | AC02, AC03 | Ai áp dụng sự kiện | checkout điều phối; event ngược | checkout | `fulfillment` lưu sự kiện, gọi GHN; worker `checkout` đổi đơn, ghi Cờ, gọi `payment` | default: module-architecture §7, 32 Q7 | no |
| Q4 | AC02 | Khoá khử trùng lặp | Type+Status+Time; Status+Time | Status+Time | `dedup_key` = `ghn_status` + thời điểm GHN; webhook và Đối soát cùng cập nhật gộp một | default: 03-api (mã Vận đơn + trạng thái + thời điểm) | no |
| Q5 | AC02 | Webhook không khớp Vận đơn | 200 bỏ; 4xx | 200 bỏ | khớp `OrderCode`; không khớp→200 + log cảnh báo, không lưu; `creation_unknown` do Đối soát chốt | default: `shipment_id` NOT NULL; non-2xx chặn FIFO | no |
| Q6 | AC06 | Tên header | — | `X-GHN-Webhook-Secret` | custom header ở Portal GHN; so sánh độ dài trước `timingSafeEqual`; không áp giới hạn chung | default: research-ghn-status, 05-auth-security §7 | no |
| Q7 | AC06 | Thiếu secret trong env | khởi động lỗi; từ chối mọi request | từ chối | biến tuỳ chọn như GHN_*; thiếu→mọi webhook 401 | default: 32 Q12, fail closed | no |
| Q8 | AC05 | T11/T12 cho đơn nào | COD; COD+ONLINE | COD+ONLINE | như T10, actor SYSTEM; đơn online T12 chưa tạo Hoàn tiền (106) | default: business/05 T11/T12, ticket | no |
| Q9 | AC01, AC05 | `orders.delivered_at` chưa có | thêm; không | thêm | thêm cột; T11 ghi thời điểm GHN báo (`Time` của sự kiện `delivered`), không phải lúc áp dụng | default: 11-database §4.6, ordering §3; mốc: người dùng, G2 2026-12-24 (gap R1) | no |
| Q10 | AC02 | Tới sớm / mâu thuẫn | — | theo §9.3 | đơn chưa `SHIPPING` (T10 chưa xong)→tới sớm; đơn đã ở trạng thái cuối khác→mâu thuẫn, log | default: 04-data-flows §9.3 | no |
| Q11 | AC02 | Thử lại sự kiện | — | 1, 2, 5, 10, 30, 60 phút… | ngừng sau 10 lần hoặc 24h, log lỗi cảnh báo | default: 04-data-flows §9.3, 08-operations §4 | no |
| Q12 | AC03 | Backoff Đối soát lưu ở đâu | cột `shipments`; trong lượt chạy | cột | `poll_attempts`, `next_poll_at`; lỗi tạm→backoff, 10 lần/24h thì ngừng + cảnh báo; 400 cho mã GHN đã biết→ngừng Vận đơn đó + cảnh báo; 403→cảnh báo, dừng lượt | default: fulfillment §10.1, research | no |
| Q13 | AC04 | Cờ lặp | — | một Cờ mở mỗi loại | `hasOpen` trước `add` | default: 32 | no |
| Q14 | AC04 | `cancel` do hệ thống | — | đã qua bước | Vận đơn đã `CANCELLED` bởi `cancelShipment`→bỏ qua; còn lại Cờ | default: ticket | no |
| Q15 | AC02 | Sự kiện phát ra | phát ngay; để Ticket 35 | để Ticket 35 | chưa phát outbox `fulfillment.shipment-delivered`/`.returned-to-sender`/`.shipment-exception`: processor ném lỗi khi event không có consumer (`outbox-processor.service.ts`), nên phát khi chưa có consumer (email, Ticket 35) sẽ thử lại rồi chết; Ticket 35 thêm việc phát cùng consumer | default (sửa lúc code 2026-12-24): fulfillment §6, outbox-processor | no |
| Q16 | AC03 | Lịch job | — | hàng đợi outbox | sửa lúc code: BullMQ chỉ cho một `process` mỗi hàng đợi, nên hai job (Đối soát 15 phút, áp dụng sự kiện mỗi phút) chạy trên hàng đợi outbox qua port `RecurringJobs`; review: lượt Đối soát chỉ bắt đầu tra GHN trong 60 giây để không giữ chân job bàn giao | default: fulfillment §7; review P1 | no |
| Q17 | AC02, AC03 | Metric, cảnh báo | gauge; log | log | log lỗi khoá cố định khi ngừng; gauge để sau: `MetricsModule` chỉ ở API, `fulfillment` chạy cả worker | default: 08-operations §4, alert = log như outbox | no |
| Q18 | AC05 | "Cần nhận lại hàng" ở T12 | cột; suy từ trạng thái | suy từ trạng thái | không thêm cột; xác nhận nhập lại là Ticket 34 | default: business/05 §4.7, US-607 | no |
| Q19 | all | Tài liệu | — | sửa cùng PR | fulfillment §5.2/§6/§9, 11-database, 12-configuration, payments §3, map COD quyết định 19, traceability | default: code-review.md | no |
| Q20 | AC01 | `raw_payload` có dữ liệu cá nhân (ShipperName/Phone) | lưu cả; chọn trường | chọn trường | chỉ OrderCode, ClientOrderCode, Type, Status, Time, Reason, ReasonCode | default: business/06 §5, 32 Q13 | no |

New glossary terms: none.

## 7. Source change history

—
