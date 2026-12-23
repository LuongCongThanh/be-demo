# 125-transactional-outbox: Plan

Spec: [125-transactional-outbox-spec.md](125-transactional-outbox-spec.md) (decisions and questions: spec section 5). Mode: full.

Mẫu: ghi trong giao dịch như `AuditLogService`; Redis như `redis-rate-limit.store.ts`. Giờ qua `Clock` (Q9). Worker không HTTP. Không đụng `app.module.ts`.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02 | migration, `schema.prisma`, `enums.prisma`, `outbox.port.ts`, `outbox.service.ts`, `prisma-outbox.store.ts`, `outbox.module.ts` | `outbox-event.util.spec.ts`, `outbox.service.spec.ts` | TC-OBX-001..003 | — |
| S2 | AC03, AC06, AC09 | `infrastructure/queue/*`, `outbox-dispatcher.service.ts`, `outbox-worker.module.ts`, `worker.ts`, `worker.module.ts`, `package.json` | `outbox-dispatcher.service.spec.ts`, `worker.module.spec.ts` | TC-OBX-004, 005, 012 | S1 |
| S3 | AC04, AC05, AC07, AC08 | `outbox-processor.service.ts`, registry, `outbox-maintenance.service.ts`, metrics, canonical docs | `outbox-processor.service.spec.ts`, `outbox-consumer-registry.service.spec.ts`, `outbox-event.util.spec.ts` | TC-OBX-006..011, 013 | S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | prisma/schema/schema.prisma, prisma/schema/enums.prisma, prisma/migrations/20261223100000_outbox_events/migration.sql | model `OutboxEvent` cuối `schema.prisma`, enum `OutboxEventStatus` cuối `enums.prisma` (Q1); partial IX `(next_attempt_at) WHERE status IN ('PENDING','ENQUEUED')` viết tay; IX `(status, processed_at)` cho dọn | — | — |
| AC02 | src/infrastructure/outbox/outbox.port.ts, src/infrastructure/outbox/outbox-event.util.ts, src/infrastructure/outbox/outbox.service.ts, src/infrastructure/outbox/outbox-store.port.ts, src/infrastructure/outbox/prisma-outbox.store.ts, src/infrastructure/outbox/outbox.module.ts | `Outbox.publish({ type, aggregateType, aggregateId, payload })` → `eventId`; không có giao dịch → lỗi (Q10); kiểm `type`, payload phẳng (Q11); dòng `PENDING`, `next_attempt_at = now` | — | lỗi ném cho caller, giao dịch rollback |
| AC03 | src/infrastructure/queue/queue.module.ts, src/infrastructure/queue/job-queue.port.ts, src/infrastructure/queue/bullmq-job-queue.ts, src/infrastructure/outbox/outbox-dispatcher.service.ts, src/infrastructure/outbox/outbox.constants.ts | lô 100 `FOR UPDATE SKIP LOCKED`, `add` với `jobId = eventId`, `removeOnComplete/Fail`, rồi `ENQUEUED` + hạn kiểm 15 phút; reconcile 5 phút (Q4, Q14) | — | Redis lỗi → rollback, dòng giữ `PENDING` (ADR 0008) |
| AC04 | src/infrastructure/outbox/outbox-processor.service.ts, src/infrastructure/observability/metrics/metrics.module.ts, src/infrastructure/outbox/outbox-metrics.service.ts | chạy mọi consumer của `type`; đủ xác nhận → `DONE` + `processed_at`; lỗi → `attempts+1`, `PENDING` + backoff (Q2, Q3); lần 10 → `FAILED` + log error `outbox.event.failed` (Q6, Q7); gauge số `FAILED`, tuổi `PENDING` cũ nhất, giây `ENQUEUED` quá hạn kiểm | — | dòng đã `DONE`/`FAILED` → bỏ qua |
| AC05 | src/infrastructure/outbox/outbox-consumer.port.ts, src/infrastructure/outbox/outbox-consumer-registry.service.ts | `OutboxConsumer { type, sideEffect, handle(event, dedupKey) }`; đăng ký trùng `(type, sideEffect)` → lỗi; dedup key `<eventId>-<sideEffect>` (Q5) | — | — |
| AC06 | src/worker.ts, src/worker.module.ts, src/infrastructure/outbox/outbox-worker.module.ts, src/infrastructure/outbox/outbox-worker.service.ts, package.json, test/support/create-test-worker.ts | `createApplicationContext(WorkerModule)` rồi `OutboxWorker.start()`, shutdown đóng Worker/Queue; script `start:worker`, `start:worker:dev` (Q13) | — | — |
| AC07 | src/infrastructure/outbox/outbox-maintenance.service.ts | job scheduler hằng ngày xoá `DONE` có `processed_at < now − 90 ngày`, theo lô | — | — |
| AC08 | docs/canonical/architecture/01-system.md, docs/canonical/architecture/04-data-flows.md, docs/canonical/architecture/11-database.md, docs/canonical/architecture/08-operations.md, docs/canonical/architecture/12-configuration.md, docs/canonical/adr/0003-inventory-reservations-and-transactional-outbox.md, docs/canonical/adr/0007-outbox-done-means-downstream-ack.md, .env.example | 01 §9–10; 04 §10; 11 §7; metric, worker (08, Q16); `REDIS_URL` (12, Q8); trạng thái ADR | — | — |
| AC09 | package.json, package-lock.json, docs/openapi/openapi.json | thêm `bullmq` (Q12); `openapi:write` không diff | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| prisma/schema/schema.prisma, prisma/schema/enums.prisma | nơi duy nhất cho model và enum (prisma-conventions §1) | chỉ thêm khối mới ở cuối file | Prisma Client toàn repo; Ticket 126 cũng thêm |
| src/infrastructure/observability/metrics/metrics.module.ts | gauge outbox phải nằm trên `/metrics` của API (Q7) | metric HTTP giữ nguyên | `AppModule`, `metrics.e2e-spec.ts` |
| package.json | dependency và script worker | script cũ giữ nguyên | build, CI |

## 2. Tests per AC

Test design: `.delivery/125-transactional-outbox/test-design.json`. E2E: `test/system/outbox.e2e-spec.ts` trên PostgreSQL + Redis thật, prefix BullMQ riêng, `FakeClock`, worker từ `create-test-worker.ts`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | outbox-event.util.spec.ts: payload phẳng hợp lệ; object lồng, mảng bị từ chối<br>outbox.e2e-spec.ts: TC-OBX-001 enum 4 giá trị và partial IX có `WHERE status IN (...)` | — | — | — |
| AC02 | outbox.service.spec.ts: ngoài giao dịch ném lỗi; `type` sai định dạng ném lỗi; hợp lệ ghi `PENDING`, `attempts 0`, `next_attempt_at = now`<br>outbox.e2e-spec.ts: TC-OBX-002 giao dịch rollback thì không còn dòng; TC-OBX-003 commit thì có dòng `PENDING` | — | — | — |
| AC03 | outbox-dispatcher.service.spec.ts: dòng đến hạn → enqueue + `ENQUEUED`; chưa đến hạn bỏ qua; queue lỗi → giữ `PENDING`; reconcile: hạn kiểm ≤ now enqueue lại, > now không; vòng 1 giây<br>outbox-worker.service.spec.ts: lịch và handler job<br>outbox.e2e-spec.ts: TC-OBX-004 dispatch đưa job vào BullMQ và `ENQUEUED`; TC-OBX-005 dòng kẹt quá 15 phút được enqueue lại, dòng mới không; TC-OBX-014 lịch reconcile 5 phút, purge hằng ngày | — | — | — |
| AC04 | outbox-processor.service.spec.ts: bảng quyết định đủ xác nhận / lỗi còn lượt / lỗi lần 10 / không consumer / đã `DONE`<br>outbox-event.util.spec.ts: backoff lần 1, 2, 9; lần 10 → hết lượt<br>outbox.e2e-spec.ts: TC-OBX-006 consumer xác nhận → `DONE`; TC-OBX-007 lỗi → `PENDING`, `attempts 1`, +1 phút, tua giờ rồi `DONE`; TC-OBX-008 lỗi lần 10 → `FAILED`, log error; TC-OBX-009 `/metrics` đúng giá trị 3 gauge; TC-OBX-011 `type` không consumer đi đường retry, không `DONE` | — | — | — |
| AC05 | outbox-consumer-registry.service.spec.ts: lấy consumer theo `type`; trùng `(type, sideEffect)` ném lỗi; dedup key ổn định<br>outbox.e2e-spec.ts: TC-OBX-010 consumer A xong, B lỗi, lần sau A nhận cùng dedup key và tác dụng phụ chỉ một lần | — | — | — |
| AC06 | worker.module.spec.ts: `AppModule` không import module worker, `WorkerModule` có<br>outbox.e2e-spec.ts: TC-OBX-012 app API không có dispatcher hay Worker BullMQ; context worker có | — | — | — |
| AC07 | outbox-event.util.spec.ts: mốc dọn = now − 90 ngày (89, 90, 91 ngày)<br>outbox.e2e-spec.ts: TC-OBX-013 `DONE` 91 ngày bị xoá; `DONE` 89 ngày, `FAILED` và `PENDING` cũ giữ nguyên | — | — | — |
| AC08 | — (tài liệu: `step:script:conventions`, review) | — | — | — |
| AC09 | — (`step:script:swagger`, `step:script:migrate-drift`; `openapi.json` không diff) | — | — | — |

## 4. Shared-environment writes (approved at G1)

Không có. DB test và Redis dùng chung với Ticket 126: lệnh chạm DB test qua script khoá; Redis theo prefix riêng.

## 6. Test → evidence map

`evidence-map.json` (khoá = tiêu đề test): TC-OBX theo AC như §2; `step:script:conventions` → AC08; `step:script:swagger`, `step:script:migrate-drift` → AC09.

## 7. Review

Vòng 1: sửa S1–S4, S7, S8a–c, S9a–c, P1, P2 (report §4); thêm `outbox-worker.service.ts`, TC-OBX-014.
