# 125-transactional-outbox: Transactional outbox dùng chung: bảng `outbox_events`, dispatcher và worker — Spec

|  |  |
| --- | --- |
| Ticket | [125](../../../docs/supporting/plan/tasks/todo/125-transactional-outbox.md) |
| Linked docs | ADR 0003, ADR 0007, ADR 0008, ADR 0016, `04-data-flows.md` §10/§12/§13, `11-database.md` §4.10/§7, `08-operations.md`, `business/06` mục 5, map COD quyết định 18 |
| API contract | `docs/openapi/openapi.json` (repo sinh ra; không đổi) |
| External status | — |

## 1. What the ticket does

Dựng hạ tầng outbox dùng chung theo ADR 0003 và ADR 0007: bảng `outbox_events`, port ghi sự kiện trong transaction của caller, dispatcher đưa dòng đến hạn vào BullMQ, consumer đăng ký theo `type`, retry có backoff, `failed` kèm cảnh báo, quét dòng kẹt và dọn dòng `done` sau 90 ngày, tất cả chạy trong tiến trình worker riêng `src/worker.ts`. Không có producer hay consumer nghiệp vụ nào trong ticket này (Ticket 32, 35, 29 sẽ dùng). Mục "Kiểm thử" của ticket được phủ bằng test của AC01–AC07. Giao lần đầu, không có commit trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Bảng `outbox_events`: `pending → enqueued → done \| failed`, `attempts`, `next_attempt_at`, partial IX; payload chỉ ID và mã | local | — | model, enum, migration, partial IX viết tay (Q1) | prisma | — |
| AC02 | API ghi outbox trong transaction của caller (cùng commit), ở `infrastructure/outbox` | local | — | port `Outbox` + adapter Prisma; rollback mất dòng; ngoài transaction → lỗi (Q10, Q11) | infrastructure/outbox | — |
| AC03 | Dispatcher: `pending` đến hạn → BullMQ → `enqueued`; quét định kỳ enqueue lại dòng kẹt `enqueued` quá ngưỡng | local | — | dispatcher + reconcile (Q4, Q14) | infrastructure/outbox, queue | — |
| AC04 | Chỉ `done` khi consumer xác nhận; retry có backoff; hết retry → `failed` + cảnh báo, không `done` | local | — | processor, backoff, log lỗi + metric (Q2, Q3, Q6, Q7) | infrastructure/outbox | — |
| AC05 | Consumer đăng ký theo `type`; nhận dedup key ổn định (`event_id` + loại tác dụng phụ); chạy lại không lặp tác dụng phụ | local | — | registry + `OutboxConsumer` (Q5) | infrastructure/outbox | — |
| AC06 | Tiến trình worker riêng `src/worker.ts`; API không chạy dispatcher | local | — | `worker.ts`, `worker.module.ts`, script chạy (Q13) | src root | — |
| AC07 | Xoá dòng `done` sau 90 ngày (business/06 mục 5) | local | — | job dọn hằng ngày | infrastructure/outbox | — |
| AC08 | Cập nhật 01-system, 04-data-flows, 11-database, 08-operations, 12-configuration, trạng thái triển khai ADR 0003, ADR 0007 theo code | local | — | tài liệu canonical (Q8, Q16) | docs | — |
| AC09 | Thêm dependency BullMQ; OpenAPI không đổi | local | — | `package.json`, lockfile; `openapi.json` không diff (Q12) | package | — |

To code: AC01–AC09. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| HTTP | unchanged | không route mới; `openapi.json` không đổi | AC09 |
| `GET /metrics` | changed (nội bộ) | thêm metric outbox (Q7); không thuộc OpenAPI | AC04 |
| Port `Outbox.publish(event)` (trong code) | new | `{ type, aggregateType, aggregateId, payload }` → `eventId` | AC02 |

New errors to handle: ghi outbox khi không có transaction đang mở → lỗi lập trình (Q10); `type` sai định dạng → lỗi (Q11).

## 4. Screens / modules

- `infrastructure/outbox`: port `Outbox` (ghi), port đăng ký consumer, adapter Prisma, dispatcher, reconcile, processor, dọn dòng `done`.
- `infrastructure/queue`: kết nối BullMQ từ `REDIS_URL`, hàng đợi `outbox`, job scheduler.
- `src/worker.ts` + `worker.module.ts`: application context không HTTP; API (`main.ts`) chỉ ghi outbox.
- Prisma: model `OutboxEvent`, enum `OutboxEventStatus`, migration với partial IX viết tay.
- Redis lỗi: dòng tích ở `pending`, API vẫn chạy (ADR 0008, 04 §13).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Giá trị enum trạng thái (doc ghi chữ thường) | A viết hoa `PENDING`…; B chữ thường | A: mọi enum Prisma của repo viết hoa (`InventoryReservationStatus`, `ConsentPurpose`) | A | default: sibling (Ticket 88, 103) | no |
| Q2 | AC04 | Retry nằm ở đâu | A dòng DB về `pending` + `next_attempt_at`, job BullMQ 1 lần; B retry của BullMQ | A: PostgreSQL là nguồn sự thật, Redis mất không mất lượt thử | A | ADR 0008; 04-data-flows §13 | no |
| Q3 | AC04 | Số lần thử và backoff | — | Tối đa 10 lần; chờ 1 phút × 2^(n−1), trần 6 giờ (≈ 8,5 giờ tới `failed`) | như đề xuất | default: sibling (04 §12: GHN tối đa 10 lần) | no |
| Q4 | AC03 | Ngưỡng kẹt `enqueued`, chu kỳ quét | — | Kẹt khi `enqueued` quá 15 phút (`next_attempt_at` = hạn kiểm); quét mỗi 5 phút | như đề xuất | 08-operations cảnh báo 15 phút; 04 §12 | no |
| Q5 | AC04, AC05 | Nhiều consumer cùng một `type` | A một job mỗi sự kiện, chạy mọi consumer, `done` khi tất cả xác nhận; B một dòng mỗi consumer | A: bảng có một `status` mỗi sự kiện; dedup key giữ chạy lại an toàn | A | 11-database §4.10; 04 §10 | no |
| Q6 | AC04 | `type` chưa có consumer | A coi là lỗi, đi đường retry rồi `failed`; B `done` ngay | A: không có xác nhận downstream thì không `done` (ADR 0007); retry che lúc deploy lệch | A | ADR 0007 | no |
| Q7 | AC04 | "Phát cảnh báo" là gì | A log error có cấu trúc + metric trên `/metrics`; B chỉ log | A: 08-operations cảnh báo theo tuổi `pending`/`enqueued`; gauge đọc DB lúc scrape | A | 08-operations §Async, cảnh báo | no |
| Q8 | AC08 | Biến môi trường mới | A không thêm, dùng `REDIS_URL`, ngưỡng là hằng số; B thêm biến cho ngưỡng | A: ngưỡng đã chốt trong tài liệu; 12-configuration chỉ sửa dòng `REDIS_URL` | A | default: scope = ACs | no |
| Q9 | AC03, AC04, AC07 | Giờ so hạn | — | Lấy `Clock.now()` truyền vào truy vấn, không `now()` của DB, để test tua giờ | như đề xuất | ADR 0016 | no |
| Q10 | AC02 | Gọi ghi outbox khi chưa mở transaction | A ném lỗi; B tự mở transaction | A: AC đòi cùng commit với thay đổi domain; tự mở thì mất tính nguyên tử | A | ticket Phạm vi; ADR 0003 | no |
| Q11 | AC01, AC02 | Ràng buộc payload và `type` | — | Payload phẳng (string/number/boolean/null, chỉ ID và mã); `type` dạng `<module>.<sự-kiện>` | như đề xuất | 04 §10 (không PII, danh mục sự kiện) | no |
| Q12 | AC09 | Thêm `bullmq` vào dependencies | — | Thêm `bullmq` (dùng `ioredis` sẵn có); không phải PR nâng dependency nên `contract-guard` không áp dụng | như đề xuất | ticket Tiêu chí hoàn tất | no |
| Q13 | AC06 | Cách chạy worker | — | Script `start:worker` (`node dist/worker.js`) và `start:worker:dev`; cùng image, đổi lệnh khi deploy | như đề xuất | 08-operations (worker cùng code, entrypoint riêng) | no |
| Q14 | AC03, AC07 | Cơ chế chạy định kỳ | — | Dispatcher vòng lặp 1 giây, lô 100, `FOR UPDATE SKIP LOCKED`; quét kẹt và dọn là job scheduler BullMQ | như đề xuất | 04 §12 (repeatable job, một instance) | no |
| Q15 | — | Điểm dừng giao hàng | — | `pr`: người dùng yêu cầu giao trọn ticket | `pr` | user, 2026-12-23 (giao trọn) | no |
| Q16 | AC06, AC08 | Health riêng của worker (08-operations) | A ngoài phạm vi, ghi "chưa có"; B thêm | A: ticket không nêu; không có cổng HTTP trong worker | A | default: scope = ACs | no |

New glossary terms: none (outbox là thuật ngữ kỹ thuật, đã có trong 04-data-flows §10).

## 7. Source change history

—
