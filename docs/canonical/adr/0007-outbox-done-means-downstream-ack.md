---
status: accepted
date: 2026-09-18
implementation: not-started
supersedes: []
superseded-by: []
---

# Một outbox event chỉ "xong" khi có downstream acknowledgement, không phải khi enqueue

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Một dòng outbox chỉ ở trạng thái `done` sau khi downstream xác nhận tác dụng phụ thành công; nếu hết retry mà chưa được xác nhận, chuyển sang `failed` và báo cần xử lý — không coi là `done`. Enqueue vào BullMQ không phải hoàn tất: Redis có thể làm mất job trước khi worker chạy, nên cần giữ trạng thái đang chờ xác nhận và quét đối chiếu để phát hiện, enqueue lại dòng bị kẹt. Vòng đời trạng thái và retry chi tiết: [07-async-events-jobs.md](../architecture/07-async-events-jobs.md).

## Các phương án đã cân nhắc

ADR gốc không ghi riêng mục này.

## Hệ quả

ADR gốc không ghi riêng mục này.

## Trạng thái triển khai

- Chưa có: bảng outbox, BullMQ và worker; `package.json` không có thư viện queue nào. Theo dõi: [Ticket 35](../../supporting/plan/tasks/todo/35-order-notifications/spec.md).
