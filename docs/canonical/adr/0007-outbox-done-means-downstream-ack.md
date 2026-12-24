---
status: accepted
date: 2026-09-18
implementation: done
supersedes: []
superseded-by: []
---

# Một outbox event chỉ "xong" khi có downstream acknowledgement, không phải khi enqueue

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Một dòng outbox chỉ ở trạng thái `done` sau khi downstream xác nhận tác dụng phụ thành công; nếu hết retry mà chưa được xác nhận, chuyển sang `failed` và báo cần xử lý — không coi là `done`. Enqueue vào BullMQ không phải hoàn tất: Redis có thể làm mất job trước khi worker chạy, nên cần giữ trạng thái đang chờ xác nhận và quét đối chiếu để phát hiện, enqueue lại dòng bị kẹt. Vòng đời trạng thái và retry chi tiết: [04-data-flows.md](../architecture/04-data-flows.md).

## Các phương án đã cân nhắc

ADR gốc không ghi riêng mục này.

## Hệ quả

ADR gốc không ghi riêng mục này.

## Trạng thái triển khai

- Đã có ([Ticket 125](../../supporting/plan/tasks/done/125-transactional-outbox.md)): bảng `outbox_events` (`PENDING → ENQUEUED → DONE | FAILED`), BullMQ và tiến trình worker `src/worker.ts`. Dòng chỉ `DONE` khi mọi consumer của `type` xác nhận; lỗi thì về `PENDING` có backoff, lần thứ 10 thì `FAILED` kèm log lỗi và số liệu `/metrics`; `type` chưa có consumer không bao giờ `DONE`. Quét mỗi 5 phút enqueue lại dòng `ENQUEUED` quá 15 phút. Chi tiết: [04-data-flows.md §10](../architecture/04-data-flows.md#10-transactional-outbox-và-danh-mục-sự-kiện).
- Consumer nghiệp vụ đầu tiên: `fulfillment.handover-requested` tạo Vận đơn GHN (Ticket 32). Email (Ticket 35) và thanh toán online (Ticket 29) chưa có.
