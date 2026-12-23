# 125-transactional-outbox: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [125-transactional-outbox](../../../docs/supporting/plan/tasks/done/125-transactional-outbox.md) — Transactional outbox dùng chung: bảng `outbox_events`, dispatcher và worker |
| Code | `feature/125-transactional-outbox` — commits: `git log --oneline --grep "(125)"` |
| Date | 2026-12-23 |
| Mode | full (slices S1–S3) |
| Results | unit 1543/1543 (`npm test` 1115/1115, cả khi không có `.env`) · e2e 16/16 · rebase f6017ed9: xanh · real API — |

## 1. Summary

AC01–AC09 đạt, không AC nào bị chặn. Bảng `outbox_events` (enum `OutboxEventStatus` viết hoa, partial IX viết tay) và port `Outbox.publish` ghi trong giao dịch của caller, gọi ngoài giao dịch thì ném lỗi. Tiến trình worker riêng `src/worker.ts` gọi `OutboxWorker.start()`: dispatcher (khoá `SKIP LOCKED`, đánh dấu `ENQUEUED` và commit rồi mới thêm job BullMQ), xử lý job, quét dòng kẹt mỗi 5 phút, dọn `DONE` quá 90 ngày; API không nạp phần nào trong số đó. Dòng chỉ `DONE` khi mọi consumer xác nhận; lỗi thì retry theo backoff lưu ở PostgreSQL, lần thứ 10 thì `FAILED` kèm log lỗi và số liệu `/metrics`. Chưa có producer hay consumer nghiệp vụ (Ticket 32, 35, 29).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Bảng `outbox_events`, enum trạng thái, partial IX `next_attempt_at` | `outbox.e2e-spec.ts:60` TC-OBX-001; `migrate-drift` | nestjs_demo_test | ✅ | `evidence/125-transactional-outbox/e2e/AC01/` |
| AC02 | `Outbox.publish` ghi trong giao dịch của caller, rollback thì mất | `outbox.e2e-spec.ts:72` TC-OBX-002, `:83` TC-OBX-003; `outbox.service.spec.ts` | nestjs_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | Dispatcher đưa dòng đến hạn vào BullMQ; quét lại dòng kẹt; lịch 5 phút | `outbox.e2e-spec.ts:101` TC-OBX-004, `:115` TC-OBX-005, `:173` TC-OBX-014; `outbox-dispatcher.service.spec.ts` (cả vòng 1 giây), `outbox-worker.service.spec.ts` | nestjs_demo_test, Redis prefix riêng | ✅ | `…/e2e/AC03/` |
| AC04 | `DONE` chỉ khi consumer xác nhận; backoff; lần 10 `FAILED` + cảnh báo; `/metrics` | `outbox.e2e-spec.ts:182` TC-OBX-006, `:192` TC-OBX-007, `:206` TC-OBX-008, `:238` TC-OBX-011, `:249` TC-OBX-009; `outbox-processor.service.spec.ts` | nestjs_demo_test, Redis prefix riêng | ✅ | `…/e2e/AC04/` |
| AC05 | Giao lại cùng dedup key | `outbox.e2e-spec.ts:224` TC-OBX-010; `outbox-consumer-registry.service.spec.ts` | nestjs_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | API không chạy dispatcher, worker context có | `outbox.e2e-spec.ts:295` TC-OBX-012 | nestjs_demo_test | ✅ | `…/e2e/AC06/` |
| AC07 | Xoá `DONE` quá 90 ngày, giữ dòng trẻ hơn và chưa xong; lịch hằng ngày | `outbox.e2e-spec.ts:276` TC-OBX-013, `:173` TC-OBX-014; `outbox-event.util.spec.ts` | nestjs_demo_test | ✅ | `…/e2e/AC07/` |
| AC08 | Tài liệu canonical và ADR 0003/0007 khớp code | `step:script:conventions` | — | ✅ | `…/logs/` |
| AC09 | Thêm `bullmq`; `openapi.json` không diff; migration không lệch | `step:script:swagger`, `step:script:migrate-drift` | — | ✅ | `…/logs/` |

Evidence index: `evidence/125-transactional-outbox/INDEX.md` (17 dòng, 0 FAIL). Look first: `e2e/AC04/` (retry, `FAILED`, giá trị gauge) và `e2e/AC03/` (commit trước, Redis sau; lịch job).

### Verification

Gate: `.delivery/125-transactional-outbox/logs/gate/verify/summary.md`, `.delivery/125-transactional-outbox/verification.json`: 13 bước GREEN; `check-verification` → VERIFICATION OK. Không bỏ bước tuỳ chọn nào, không có ngoại lệ chấp nhận.

- Lệnh chạm DB test (mọi gate, JSON e2e) chạy qua wrapper khoá DB chung với worktree 126; wrapper reset DB test trước mỗi lệnh.
- BullMQ e2e dùng prefix `e2e-outbox-<uuid>`, `obliterate` khi đóng.
- `metrics.e2e-spec.ts` (2 test) chạy làm hồi quy vì `MetricsModule` import `OutboxModule`; không map AC.
- Review vòng 1 sửa TC-OBX-009 (assert giá trị) và đổi tên TC-OBX-013; không bỏ assertion nào.

## 3. External requests

Không có.

## 4. Code review

Mode `parallel`: hai worker riêng, chỉ đọc (Standards: `logs/review-standards.md`, Spec: `logs/review-spec.md`). Main session tự mở code xác nhận S1, S3, S4, S7/P4, S9a, P1; worker mở các dòng còn lại trước khi sửa. Một vòng sửa, round check `review-r1` GATE GREEN.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | major | `job-queue.port.ts:6`, `bullmq-job-queue.ts:22` | Symbol token + `@Inject` | module-architecture: port là abstract class | fixed: `JobQueueOptions` abstract class + `useValue`; bỏ `OUTBOX_WORKER_OPTIONS` |
| S2 | minor | `outbox-worker.module.ts` | module chứa logic start, cờ `autoStart` chỉ cho test | module là composition root | fixed: `OutboxWorker.start()` (`outbox-worker.service.ts:19`), `worker.ts` gọi; test gọi `startJobs()` cùng service để không chạy vòng 1 giây |
| S3 | minor | `queue.module.ts:4` | `queue/` import hằng của `outbox/` (vòng) | code-quality §2 | fixed: `QueueModule.register(options)` |
| S4 | minor | `outbox-dispatcher.service.ts:74` | `catch {}` bỏ mất lỗi | error-logging | fixed: warn kèm lỗi đầu tiên (`:82`), có test |
| S5 | minor | `worker.module.spec.ts` | test wiring | strategy NT5 | fixed (Repair S2): xoá spec; nó import `AppModule`/`WorkerModule`, `ConfigModule.forRoot({ validate })` ném 2 unhandled rejection khi không có `.env` (CI unit-test đỏ, run 51284655423); AC06 còn TC-OBX-012; review Repair: mode main |
| S6 | minor | `outbox-dispatcher.service.spec.ts:27`, processor, service spec | stub `vi.fn` + `as unknown as` | strategy: fake theo port | reported: mẫu có sẵn ở 29 spec |
| S7 | minor | `12-configuration.md:28` | "Đọc ở" của `REDIS_URL` thiếu adapter BullMQ | AC08 | fixed (bảng được prettier căn lại) |
| S8a | nit | `outbox-event.util.ts:32` | `FailureOutcome` trùng `OutboxRetry` | DRY | fixed: dùng `OutboxRetry` |
| S8b | minor | `outbox-processor.service.ts:47` | log `outbox.event.failed` cả khi update không khớp dòng | đúng hành vi cảnh báo | fixed: chỉ log khi khớp; test hai trường hợp |
| S8c | nit | `create-test-worker.ts:20` | comment nhắc `start()` cũ | — | fixed |
| S8d | nit | `outbox-consumer.port.ts` | `OutboxEvent` trùng tên model Prisma | — | reported: khác module, không import chung |
| S9a | nit | `outbox-event.util.spec.ts:77` | so hàm với chính nó | test có ý nghĩa | fixed: bỏ |
| S9b | minor | `outbox.e2e-spec.ts:198` | spy restore cuối test | dọn mock | fixed: try/finally |
| S9c | minor | `outbox.e2e-spec.ts:255` | tiền tố `CMP retention` không phải mã thật | strategy: tên test | fixed: `06-compliance §5`; `business/06 §5` có `/` làm `collect-evidence` coi khoá là file unit (dòng FAIL "test file not found") |
| T1 | — | `docs/canonical/testing/traceability.md:125` | dòng Outbox (P0) `Not assessed` | traceability: Ghi PASS | reported: Task `—`, kịch bản cần producer Order (Ticket 32, 35, 29); ô `PASS` cần SHA commit |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `prisma-outbox.store.ts:95`, `outbox.e2e-spec.ts:249` | tuổi `ENQUEUED` tính từ `created_at`, cảnh báo 15 phút sai; test chỉ kiểm có metric | AC04 | fixed: gauge `outbox_enqueued_overdue_seconds` = now − hạn kiểm sớm nhất, 0 khi chưa quá hạn; TC-OBX-009 assert giá trị; 08-operations cập nhật |
| P2 | missing | `outbox-worker.service.ts`, `outbox-dispatcher.service.ts` | không test lịch 5 phút / hằng ngày / vòng 1 giây | AC03, AC07 | fixed: TC-OBX-014 (`getJobSchedulers()`), `outbox-worker.service.spec.ts`, test polling |
| P3 | possibly wrong | `outbox.e2e-spec.ts:133` | "một lần" đúng theo cấu trúc Set | AC05 | reported: idempotency là hợp đồng của consumer; outbox bảo đảm dedup key ổn định (TC-OBX-010) |
| P4 | missing | `12-configuration.md:28` | trùng S7 | AC08 | fixed |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-OBX-001 | yes | + migrate-drift |
| AC02 | TC-OBX-002, 003 | yes | — |
| AC03 | TC-OBX-004, 005, 014 | yes | lịch qua BullMQ thật |
| AC04 | TC-OBX-006–009, 011 | yes | gauge assert giá trị |
| AC05 | TC-OBX-010 | yes | xem P3 |
| AC06 | TC-OBX-012 | yes | — |
| AC07 | TC-OBX-013, 014 | yes | — |
| AC08 | `step:script:conventions` | yes | review tài liệu |
| AC09 | `step:script:swagger`, `step:script:migrate-drift` | yes | — |

### 4.4 Scope

`check-scope`: SCOPE OK, shared 0. File mới ở vòng 1: `outbox-worker.service.ts` (+ spec), đã thêm vào plan dòng AC06. File chung: `schema.prisma`/`enums.prisma` chỉ thêm cuối file; `metrics.module.ts` thêm import, `metrics.e2e-spec.ts` xanh.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Chưa có producer/consumer nghiệp vụ; `type` chưa có consumer retry đến `FAILED` (tổng backoff 511 phút) | Thấp | Ticket 32, 35, 29 |
| 2 | Worker chưa có health riêng; `docker-compose.yml` chưa có service `worker` | Thấp | Ticket sau |
| 3 | Dòng Outbox trong traceability còn `Not assessed` (T1) | Thấp | Ticket có producer Order |
| 4 | E2E toàn bộ ở máy local: TC-LOCK-002 (`sale-price-lock-order.e2e-spec.ts`, ngoài ticket) timeout 5 giây khi máy tải nặng; `e2e-test` trên CI của PR #350 xanh | Thấp | — |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| DB test `nestjs_demo_test` | 2026-12-23 | Wrapper khoá reset trước mỗi lệnh | Dòng `outbox_events` của e2e (`aggregate_type = 'e2e-outbox'`) bị xoá cuối spec |
| Redis local | 2026-12-23 | Hàng đợi `e2e-outbox-<uuid>:outbox` | Đã `obliterate` |

## 7. Re-run

```bash
npx vitest run --project app src/infrastructure/outbox src/infrastructure/queue
npx vitest run --config ./vitest.config.e2e.ts test/system/outbox.e2e-spec.ts test/system/metrics.e2e-spec.ts
dt slice-gate --key 125-transactional-outbox --label verify --trace --specs test/system/outbox.e2e-spec.ts,test/system/metrics.e2e-spec.ts
dt collect-evidence --key 125-transactional-outbox --results .delivery/125-transactional-outbox/logs/e2e.json
```
