---
status: todo
pr:
blocked-by:
  - 32-ghn-fulfillment
---

# Webhook GHN, Đối soát và trạng thái giao hàng

## Yêu cầu

**What to build:** Cập nhật trạng thái Vận đơn từ webhook GHN và polling dự phòng, chuyển đơn sang Đã giao (T11) hoặc Hoàn về người gửi (T12), và gắn Cờ khi vận chuyển gặp sự cố.

**Blocked by:** 32-ghn-fulfillment

> Tách từ [Ticket 32](../done/32-ghn-fulfillment.md) ngày 2026-12-24 (người dùng chốt khi bắt đầu giao 32). Webhook xác thực bằng secret trong header: biến môi trường `GHN_WEBHOOK_SECRET`, so sánh constant-time, sai trả 401; ghi vào [12-configuration.md](../../../../canonical/architecture/12-configuration.md).

> Sửa 2026-12-24 (người dùng chốt khi xem lại PR #359): trạng thái GHN `return*` → T12; `waiting_to_return`, `delivery_fail` không đổi trạng thái đơn. Sự cố (BR-SHP-08): `exception`, `lost`, `damage`, `scrap`, và `cancel` khi hệ thống không yêu cầu huỷ.

**Nghiên cứu:** [giới hạn webhook và đối soát GHN](../../../research/ghn-reconciliation-limits.md) (lịch retry, thứ tự theo OrderCode, 4xx không retry).

- [ ] Tạo bảng `shipment_events` (thuộc `fulfillment`, [11-database.md](../../../../canonical/architecture/11-database.md)).
- [ ] Webhook và polling áp dụng chỉ chuyển trạng thái hợp lệ, deduplicate theo sự kiện và bỏ qua mâu thuẫn/lặp.
- [ ] Polling GHN chạy mỗi 15 phút làm cơ chế dự phòng, retry có backoff và cảnh báo kỹ thuật sau lỗi kéo dài; polling chốt Vận đơn `creation_unknown` mà Ticket 32 để lại.
- [ ] Sự kiện mất/hư/sự cố/tự huỷ được gắn Cờ; trạng thái đơn không kẹt ở ĐANG GIAO.
- [ ] Đơn COD sang Đã giao (T11) gọi `payments.markCodCollected` trong cùng giao dịch để Khoản thu COD của Ticket 126 thành `collected` ([payments.md](../../../../canonical/architecture/modules/payments.md) §3). Đơn COD hoàn về người gửi (T12) gọi `payments.cancelCodReceivable` trong cùng giao dịch ([ordering.md](../../../../canonical/architecture/modules/ordering.md) §3); yêu cầu Hoàn tiền cho đơn online ở T12 thuộc Ticket 106.
