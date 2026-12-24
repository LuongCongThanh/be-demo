---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 125-transactional-outbox
  - 126-cod-receivables
  - 127-administrative-units-api
---

# Vận đơn GHN và đối soát giao hàng

## Yêu cầu

**What to build:** Hệ thống tạo và theo dõi Vận đơn GHN một cách idempotent, đồng thời xử lý webhook, polling dự phòng và trạng thái vận chuyển bất thường.

**Blocked by:** 28-cod-checkout, 125-transactional-outbox, 126-cod-receivables, 127-administrative-units-api

> Sửa 2026-12-23 ([map COD](../../initiatives/five-day-cod-slice/map.md), quyết định 16–19): bỏ phụ thuộc 29. GHN xử lý được đơn COD mà không cần thanh toán online; đơn online đi cùng luồng này khi 29 xong. Tạo Vận đơn chạy nền qua outbox của 125.

**Nghiên cứu:** [giới hạn webhook và đối soát GHN](../../../research/ghn-reconciliation-limits.md) (lịch retry, thứ tự theo OrderCode, 4xx không retry).

- [ ] Tạo bảng `order_flags` (thuộc `ordering`, [11-database.md](../../../../canonical/architecture/11-database.md)) vì đây là Ticket đầu tiên gắn Cờ; 33 lọc và gỡ Cờ, 29 dùng lại.
- [ ] Bàn giao tạo Vận đơn GHN nền; thất bại giữ đơn ở ĐANG ĐÓNG GÓI và gắn Cờ vận đơn.
- [ ] Thử lại bàn giao dùng lại Vận đơn đã tạo thay vì tạo vận đơn trùng.
- [ ] Webhook và polling áp dụng chỉ chuyển trạng thái hợp lệ, deduplicate theo sự kiện và bỏ qua mâu thuẫn/lặp.
- [ ] Polling GHN chạy mỗi 15 phút làm cơ chế dự phòng, retry có backoff và cảnh báo kỹ thuật sau lỗi kéo dài.
- [ ] Sự kiện mất/hư/sự cố/tự huỷ được gắn Cờ; trạng thái đơn không kẹt ở ĐANG GIAO.
- [ ] Đơn COD sang Đã giao (T11) gọi `payments.markCodCollected` trong cùng giao dịch để Khoản thu COD của Ticket 126 thành `collected` ([payments.md](../../../../canonical/architecture/modules/payments.md) §3). Đơn COD hoàn về người gửi (T12) gọi `payments.cancelCodReceivable` trong cùng giao dịch ([ordering.md](../../../../canonical/architecture/modules/ordering.md) §3); yêu cầu Hoàn tiền cho đơn online ở T12 thuộc Ticket 106.
- [ ] Theo US-1004, Admin xem được phường/xã chưa ánh xạ sang GHN cùng số đơn có Cờ do thiếu ánh xạ, và cập nhật ánh xạ GHN cho một phường/xã.
- [ ] Ghi người xác nhận ánh xạ; đơn có Cờ do thiếu ánh xạ tiếp tục xử lý được sau khi ánh xạ hợp lệ.
- [ ] Kiểm thử quyền Admin-only, danh sách phường chưa ánh xạ, cập nhật ánh xạ và xử lý Cờ liên quan.
