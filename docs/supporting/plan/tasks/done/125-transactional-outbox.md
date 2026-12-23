---
status: done
pr: #350
blocked-by: []
---

# Transactional outbox dùng chung: bảng `outbox_events`, dispatcher và worker

Cross-repo blocked by: —

## Yêu cầu

**Nguồn:** [map COD](../../initiatives/five-day-cod-slice/map.md), quyết định 18 (2026-12-23). [ADR 0003](../../../../canonical/adr/0003-inventory-reservations-and-transactional-outbox.md), [ADR 0007](../../../../canonical/adr/0007-outbox-done-means-downstream-ack.md), [04-data-flows.md §10](../../../../canonical/architecture/04-data-flows.md#10-transactional-outbox-và-danh-mục-sự-kiện), [11-database.md `outbox_events`](../../../../canonical/architecture/11-database.md).

**Vấn đề.** Thiết kế dùng outbox cho tạo Vận đơn GHN (Ticket 32), email theo vòng đời đơn (Ticket 35) và sự kiện thanh toán online (Ticket 29), nhưng `src/` chưa có bảng outbox, thư viện queue hay `src/worker.ts`, và chưa Ticket nào sở hữu phần hạ tầng này. Redis mới dùng cho rate limit.

**Phạm vi.**

- [x] Bảng `outbox_events` theo [11-database.md](../../../../canonical/architecture/11-database.md): trạng thái `pending → enqueued → done | failed`, `attempts`, `next_attempt_at`, partial IX `(next_attempt_at) WHERE status IN ('pending','enqueued')`; payload chỉ chứa ID và mã, không chứa PII.
- [x] API ghi outbox trong transaction của caller (cùng commit với thay đổi domain), đặt ở `infrastructure/outbox` theo [01-system.md](../../../../canonical/architecture/01-system.md).
- [x] Dispatcher đọc dòng `pending` đến hạn, đưa job vào BullMQ, chuyển `enqueued`; quét đối chiếu định kỳ enqueue lại dòng kẹt ở `enqueued` quá ngưỡng.
- [x] Dòng chỉ `done` khi consumer xác nhận tác dụng phụ thành công; hết retry thì `failed` và phát cảnh báo, không coi là `done` (ADR 0007). Retry có backoff.
- [x] Consumer được đăng ký theo `type` sự kiện; mỗi consumer nhận dedup key ổn định (`event_id` + loại tác dụng phụ) để chạy lại không lặp tác dụng phụ.
- [x] Tiến trình worker riêng (`src/worker.ts`), không chạy dispatcher trong tiến trình API.
- [x] Xoá dòng `done` sau 90 ngày (business/06 mục 5).
- [x] Kiểm thử: ghi outbox rollback cùng transaction, dispatch, consumer lỗi rồi retry, hết retry sang `failed`, dòng kẹt `enqueued` được enqueue lại, chạy lại không lặp tác dụng phụ.
- [x] Cập nhật `01-system.md`, `04-data-flows.md`, `11-database.md` (bỏ `outbox_events` khỏi danh sách chưa có), `08-operations.md` (chỉ số outbox, tiến trình worker), `12-configuration.md` (biến mới) và mục trạng thái triển khai của ADR 0003, ADR 0007 theo code.

**Ngoài phạm vi.** Consumer nghiệp vụ cụ thể (tạo Vận đơn: Ticket 32; email: Ticket 35; sự kiện thanh toán: Ticket 29). Chuyển email xác thực Tài khoản đang gửi đồng bộ qua `infrastructure/mail` sang outbox.

**Tiêu chí hoàn tất.**

- [x] Thêm dependency BullMQ theo [dependency-contract-change.md](../../../../agents/dependency-contract-change.md) nếu áp dụng; OpenAPI không đổi.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt.

## Kết quả

- PR #350. Bảng `outbox_events` (enum viết hoa `PENDING`, `ENQUEUED`, `DONE`, `FAILED`), port `Outbox.publish` ghi trong giao dịch của caller, dispatcher BullMQ, xử lý job, quét dòng kẹt mỗi 5 phút, dọn `DONE` quá 90 ngày; tiến trình worker riêng `src/worker.ts` (`npm run start:worker`), API không chạy phần nào.
- Dòng chỉ `DONE` khi mọi consumer của `type` xác nhận; lỗi thì retry 1 phút × 2^(n−1), trần 6 giờ; lần 10 `FAILED` kèm log `outbox.event.failed` và gauge trên `/metrics`. Không thêm biến môi trường; `openapi.json` không đổi.
- Chưa có producer hay consumer nghiệp vụ (Ticket 32, 35, 29); worker chưa có health riêng. Dòng Outbox của traceability giữ `Not assessed`: kịch bản cần producer Order.
- Kiểm tra: `npm test` 1115/1115, kể cả khi không có `.env` như CI; e2e 16/16 (`outbox.e2e-spec.ts`, `metrics.e2e-spec.ts`); e2e toàn bộ đạt trên CI của PR #350. Report: `.delivery/tickets/125-transactional-outbox/125-transactional-outbox-report.md`.
