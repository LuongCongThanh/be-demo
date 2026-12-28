---
status: in-progress
pr:
blocked-by:
  - 32-ghn-fulfillment
  - 129-ghn-ward-mapping-admin
---

# Phí ship GHN thời gian thực

## Yêu cầu

**What to build:** Tính thử và đặt đơn lấy Phí ship từ GHN theo cân nặng × số lượng; GHN lỗi hoặc timeout thì dùng Phí ship dự phòng và gắn Cờ.

**Blocked by:** 32-ghn-fulfillment, 129-ghn-ward-mapping-admin

> Tách từ [Ticket 32](../done/32-ghn-fulfillment.md) ngày 2026-12-24 (người dùng chốt khi bắt đầu giao 32): traceability gán BR-SHP-01/02 cho 32 nhưng 32 không có AC cho phí ship. Dùng lại adapter GHN và `order_flags` của 32. API tính phí (`POST /shiip/public-api/v2/shipping-order/fee`) nhận `to_ward_id_v2`, ID riêng của GHN, nên cần `ghn_ward_mappings` của 129 (sửa 2026-12-24 khi xem lại PR #359). Hiện Tính thử luôn dùng `DEFAULT_SHIPPING_FEE` ([ADR 0013](../../../../canonical/adr/0013-checkout-must-match-confirmed-quote.md)).

- [ ] `fulfillment.quoteShippingFee` gọi GHN tính phí theo ID phường GHN và cân nặng × số lượng, kích thước gói mặc định cấu hình được (BR-SHP-01, US-303 AC1, [fulfillment.md](../../../../canonical/architecture/modules/fulfillment.md) §3).
- [ ] GHN lỗi, timeout hoặc phường chưa ánh xạ thì trả Phí ship dự phòng với `isFallback`; đơn đặt bằng phí dự phòng có Cờ `shipping_fee_fallback` (BR-SHP-02).
- [ ] Miễn phí ship theo ngưỡng vẫn đúng khi phí lấy từ GHN (BR-SHP-03, US-303 AC3).
- [ ] Đặt đơn vẫn khớp Tính thử đã xác nhận; GHN đổi phí giữa hai bước thì trả Tính thử mới ([ADR 0013](../../../../canonical/adr/0013-checkout-must-match-confirmed-quote.md)).
