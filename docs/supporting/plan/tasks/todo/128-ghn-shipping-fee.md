---
status: todo
pr:
blocked-by:
  - 32-ghn-fulfillment
---

# Phí ship GHN thời gian thực lúc Tính thử

## Yêu cầu

**What to build:** Tính thử lấy Phí ship từ GHN theo phường/xã và cân nặng; GHN lỗi thì dùng Phí ship dự phòng để Người mua vẫn đặt được hàng.

**Blocked by:** 32-ghn-fulfillment (client GHN, bảng `ghn_ward_mappings`, bảng `order_flags`)

> Tách khỏi Ticket 32 ngày 2026-12-24 theo quyết định của chủ dự án: 32 đã lớn, nội dung ticket không nhắc tới phí. Tới khi xong, Tính thử dùng phí cố định 30.000đ.

- [ ] `fulfillment.quoteShippingFee` gọi API tính phí GHN với ID phường 2 cấp trong `ghn_ward_mappings` và tổng cân nặng (cân nặng × số lượng), kích thước gói mặc định cấu hình được (BR-SHP-01, US-303 AC1).
- [ ] GHN lỗi, quá thời gian chờ, hoặc phường chưa ánh xạ thì dùng Phí ship dự phòng; đơn đặt với phí này có Cờ `shipping_fee_fallback` (BR-SHP-02, US-303 AC2).
- [ ] Miễn phí ship theo ngưỡng vẫn đúng khi phí lấy từ GHN (BR-SHP-03, US-303 AC3).
- [ ] Đặt đơn đối chiếu phí với Tính thử theo [ADR 0013](../../../../canonical/adr/0013-checkout-must-match-confirmed-quote.md); GHN đổi phí giữa hai bước thì trả Tính thử mới.
