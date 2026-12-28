# 130-ghn-live-shipping-fee: Phí ship GHN thời gian thực — Spec

|  |  |
| --- | --- |
| Ticket | [130](../../../docs/supporting/plan/tasks/done/130-ghn-live-shipping-fee.md) |
| Linked docs | business/04 BR-SHP-01..03; business/03 US-303; ADR 0013; `modules/fulfillment.md` §3, §10.1; `08-operations.md` §15; `sources/research.md` (API tính phí GHN) |
| API contract | `docs/openapi/openapi.json` (repo sinh ra), không đổi |
| External status | GHN: API công khai; chưa thử sandbox (không có token) |

## 1. What the ticket does

Tính thử và đặt đơn lấy Phí ship từ GHN theo phường và cân nặng × số lượng. GHN lỗi, quá hạn hoặc phường chưa ánh xạ thì dùng Phí ship dự phòng, và đơn đặt bằng phí đó có Cờ để Staff theo dõi. Miễn phí ship theo ngưỡng giữ nguyên. Đặt đơn hỏi lại GHN trước khi mở giao dịch; phí khác Tính thử thì trả 409 như mọi thay đổi khác.

Ngoài phạm vi: gỡ Cờ (Ticket 33), đặt đơn online (Ticket 29), gửi kích thước gói khi tạo Vận đơn.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | `fulfillment.quoteShippingFee` gọi GHN tính phí theo ID phường GHN và cân nặng × số lượng, kích thước gói mặc định cấu hình được | local + external | GHN tính phí | adapter, `quoteShippingFee` (Q1, Q2, Q3) | fulfillment | — |
| AC02 | GHN lỗi, timeout hoặc phường chưa ánh xạ thì trả Phí ship dự phòng với `isFallback`; đơn đặt bằng phí dự phòng có Cờ `shipping_fee_fallback` | local | — | phí dự phòng, Cờ cùng giao dịch với đơn (Q4, Q5) | fulfillment, checkout | — |
| AC03 | Miễn phí ship theo ngưỡng vẫn đúng khi phí lấy từ GHN | local | — | đạt ngưỡng thì phí 0, không hỏi GHN (Q6) | checkout | — |
| AC04 | Đặt đơn vẫn khớp Tính thử đã xác nhận; GHN đổi phí giữa hai bước thì trả Tính thử mới | local | — | hỏi lại GHN trước giao dịch, so fingerprint (Q7, Q8) | checkout | — |

To code: AC01–AC04. External: GHN (kiểm bằng fake; capability `real-api` tắt).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /checkout/quote` | changed | schema giữ nguyên; `shippingFee` là phí GHN, `shippingFeeFallback` nay có thể `false` | AC01–AC03 |
| `POST /checkout/orders/COD` | changed | schema giữ nguyên; thêm lý do cho 409 "request a new quote": GHN đổi phí, GHN mất hoặc có lại | AC02, AC04 |
| GHN `POST /shiip/public-api/v2/shipping-order/fee` | external | `to_ward_id_v2`, `to_address_v2`, `weight`, `service_type_id`, `length`, `width`, `height` → `data.total` | AC01 |

New errors to handle: không có mã mới; lỗi GHN không bao giờ tới Người mua.

## 4. Screens / modules

- `fulfillment`: `ShippingFeeService`, hàm `quoteFee` của port `GhnClient`, hai biến môi trường.
- `checkout`: `CheckoutCalculatorService`, `PlaceCodOrderService`, đọc lại Tính thử.
- Test: app e2e mặc định dùng GHN giả, để máy có `GHN_TOKEN` trong `.env` không gọi GHN thật.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Kích thước gói cấu hình ở đâu | `settings` (Admin sửa); biến môi trường | biến môi trường | `GHN_PACKAGE_SIZE_CM`, mặc định `25x20x8`; sai định dạng thì app không khởi động | US-1002 AC1 chỉ có ba cấu hình Admin sửa | no |
| Q2 | AC01 | Chờ GHN bao lâu khi tính phí | `GHN_TIMEOUT` 10 giây; hạn riêng | hạn riêng | `GHN_FEE_TIMEOUT`, mặc định `3s` | 08-operations §15: Tính thử P95 < 800 ms | no |
| Q3 | AC01 | Hàm trả phí dự phòng lấy số ở đâu | `fulfillment` đọc cấu hình; caller truyền | caller truyền | `quoteShippingFee` nhận `fallbackFee`; ngưỡng ở `checkout` | ADR 0036; module-architecture §7 | no |
| Q4 | AC02 | GHN từ chối hẳn (4xx), thiếu cấu hình | lỗi cho Người mua; dự phòng | dự phòng | như GHN lỗi: phí dự phòng, log cảnh báo có lý do | US-303 AC2 | no |
| Q5 | AC02 | Ghi Cờ lúc nào, `details` gì | cùng giao dịch; sau commit | cùng giao dịch | thêm cùng giao dịch tạo đơn, `details.shippingFee` | 11-database `order_flags`; default: như Cờ khác | no |
| Q6 | AC03 | Đơn miễn phí ship có hỏi GHN, có Cờ | có; không | không | phí 0, `shippingFeeFallback` false, không Cờ | BR-SHP-03; default: không dùng phí dự phòng | no |
| Q7 | AC04 | Hỏi GHN trong hay ngoài giao dịch đặt đơn | trong; trước | trước | đọc Tính thử, hỏi GHN, rồi mới mở giao dịch | module-architecture §6 (không gọi ngoài trong giao dịch) | no |
| Q8 | AC04 | Tính thử có phí GHN nhưng lúc đặt GHN lỗi | giữ phí cũ; 409 | 409 | phí hoặc `isFallback` khác Tính thử → 409, Tính thử lại | ADR 0013: khác bất kỳ điểm nào | no |

New glossary terms: none.

## 7. Source change history

—
