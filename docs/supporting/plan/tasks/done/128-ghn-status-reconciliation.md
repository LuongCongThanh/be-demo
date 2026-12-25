---
status: done
pr: #361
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

- [x] Tạo bảng `shipment_events` (thuộc `fulfillment`, [11-database.md](../../../../canonical/architecture/11-database.md)).
- [x] Webhook và polling áp dụng chỉ chuyển trạng thái hợp lệ, deduplicate theo sự kiện và bỏ qua mâu thuẫn/lặp.
- [x] Polling GHN chạy mỗi 15 phút làm cơ chế dự phòng, retry có backoff và cảnh báo kỹ thuật sau lỗi kéo dài; polling chốt Vận đơn `creation_unknown` mà Ticket 32 để lại.
- [x] Sự kiện mất/hư/sự cố/tự huỷ được gắn Cờ; trạng thái đơn không kẹt ở ĐANG GIAO.
- [x] Đơn COD sang Đã giao (T11) gọi `payments.markCodCollected` trong cùng giao dịch để Khoản thu COD của Ticket 126 thành `collected` ([payments.md](../../../../canonical/architecture/modules/payments.md) §3). Đơn COD hoàn về người gửi (T12) gọi `payments.cancelCodReceivable` trong cùng giao dịch ([ordering.md](../../../../canonical/architecture/modules/ordering.md) §3); yêu cầu Hoàn tiền cho đơn online ở T12 thuộc Ticket 106.

## Kết quả

- PR #361. Migration `20261224150000_shipment_events`: bảng `shipment_events` (thuộc `fulfillment`, UK `(shipment_id, dedup_key)`, partial index sự kiện chờ), `shipments.poll_attempts`, `next_poll_at`, `orders.delivered_at`.
- `POST /webhooks/ghn`: header `x-ghn-webhook-secret` so constant-time với `GHN_WEBHOOK_SECRET` (thiếu biến → 401); lưu sự kiện một lần theo trạng thái + thời điểm GHN, trả 200 kể cả `OrderCode` lạ.
- Job worker `checkout.apply-shipment-events` mỗi phút: `delivered` → T11 (`delivered_at` = thời điểm GHN báo, `payments.markCodCollected`), `return*` → T12 (`payments.cancelCodReceivable`), sự cố hoặc GHN tự huỷ → Cờ `shipment_exception`; tới sớm thử lại 1–60 phút, ngừng sau 10 lần hoặc 24 giờ với log `shipment_event_apply_gave_up`; mâu thuẫn chỉ log.
- Job `checkout.reconcile-shipments` mỗi 15 phút: tra GHN, lưu trạng thái như sự kiện; chốt `creation_unknown` (có → T10, không có sau 24 giờ → `creation_failed` + Cờ); backoff 15–240 phút, 400 cho mã đã biết hoặc 10 lỗi liên tiếp → ngừng với log `shipment_reconciliation_gave_up`; 401/403 → `shipment_reconciliation_access_denied`; mỗi lượt chỉ tra trong 60 giây.
- Port `RecurringJobs`: job lặp của module chạy trên hàng đợi outbox. Chưa phát outbox `shipment-delivered`/`returned-to-sender`/`shipment-exception` (Ticket 35 thêm cùng consumer). Chưa gọi GHN thật: endpoint tra cứu chờ nghiệm thu sandbox.
- Kiểm tra: unit 1334/1334; e2e 749/749 (TC-SHP-014..032 của Ticket).
