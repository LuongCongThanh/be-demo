---
status: done
pr: #364
blocked-by:
  - 32-ghn-fulfillment
  - 129-ghn-ward-mapping-admin
---

# Phí ship GHN thời gian thực

## Yêu cầu

**What to build:** Tính thử và đặt đơn lấy Phí ship từ GHN theo cân nặng × số lượng; GHN lỗi hoặc timeout thì dùng Phí ship dự phòng và gắn Cờ.

**Blocked by:** 32-ghn-fulfillment, 129-ghn-ward-mapping-admin

> Tách từ [Ticket 32](./32-ghn-fulfillment.md) ngày 2026-12-24 (người dùng chốt khi bắt đầu giao 32): traceability gán BR-SHP-01/02 cho 32 nhưng 32 không có AC cho phí ship. Dùng lại adapter GHN và `order_flags` của 32. API tính phí (`POST /shiip/public-api/v2/shipping-order/fee`) nhận `to_ward_id_v2`, ID riêng của GHN, nên cần `ghn_ward_mappings` của 129 (sửa 2026-12-24 khi xem lại PR #359). Trước ticket này Tính thử luôn dùng `DEFAULT_SHIPPING_FEE` ([ADR 0013](../../../../canonical/adr/0013-checkout-must-match-confirmed-quote.md)).

- [x] `fulfillment.quoteShippingFee` gọi GHN tính phí theo ID phường GHN và cân nặng × số lượng, kích thước gói mặc định cấu hình được (BR-SHP-01, US-303 AC1, [fulfillment.md](../../../../canonical/architecture/modules/fulfillment.md) §3).
- [x] GHN lỗi, timeout hoặc phường chưa ánh xạ thì trả Phí ship dự phòng với `isFallback`; đơn đặt bằng phí dự phòng có Cờ `shipping_fee_fallback` (BR-SHP-02).
- [x] Miễn phí ship theo ngưỡng vẫn đúng khi phí lấy từ GHN (BR-SHP-03, US-303 AC3).
- [x] Đặt đơn vẫn khớp Tính thử đã xác nhận; GHN đổi phí giữa hai bước thì trả Tính thử mới ([ADR 0013](../../../../canonical/adr/0013-checkout-must-match-confirmed-quote.md)).

## Kết quả

- PR #364. `FulfillmentService.quoteShippingFee` hỏi `POST /shiip/public-api/v2/shipping-order/fee` theo ID phường GHN, cân nặng × số lượng và kích thước gói `GHN_PACKAGE_SIZE_CM` (mặc định `25x20x8`, số ví dụ, thay trước go-live); chờ tối đa `GHN_FEE_TIMEOUT` (mặc định 3 giây).
- Không có phí của GHN (lỗi, từ chối, quá hạn, thiếu cấu hình, phường chưa ánh xạ) thì dùng Phí ship dự phòng, log cảnh báo `shipping_fee_fallback`; đơn có một Cờ `shipping_fee_fallback` ghi trong giao dịch tạo đơn. Chưa chạy `npm run ghn:sync-wards` thì mọi đơn đều như vậy.
- Đơn đạt Ngưỡng miễn phí ship sau Voucher: phí 0, không hỏi GHN, không Cờ.
- Đặt đơn hỏi lại GHN trước khi mở giao dịch; phí hoặc dấu dự phòng khác Tính thử thì 409, client Tính thử lại.
- Chưa gọi GHN thật: chờ nghiệm thu sandbox. Gỡ Cờ thuộc Ticket 33.
- Kiểm tra: unit 1435/1435; e2e 765/765 (TC-SHP-041..045 của Ticket).
