# 128-ghn-status-reconciliation: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [128-ghn-status-reconciliation](../../../docs/supporting/plan/tasks/todo/128-ghn-status-reconciliation.md) — Webhook GHN, Đối soát và trạng thái giao hàng |
| Code | `feature/128-ghn-status-reconciliation` — commits: `git log --oneline --grep "128-ghn-status-reconciliation"` |
| Date | 2026-12-24 |
| Mode | full (slices S1, S2, S3) |
| Results | unit 1334/1334 · e2e 749/749 (1 skip có sẵn) · real API 0/0 (không chạy) |

## 1. Summary

Cả 6 AC đạt bằng test local; không AC nào bị chặn. GHN gọi `POST /webhooks/ghn` với secret header; sự kiện lưu một lần vào `shipment_events`, job worker mỗi phút áp dụng: `delivered` → T11 (COD đã thu), `return*` → T12 (huỷ Khoản thu COD), sự cố → Cờ `shipment_exception`, đơn giữ `SHIPPING`. Đối soát mỗi 15 phút tra GHN và chốt Vận đơn `creation_unknown`. GHN thật chưa được gọi (mọi test dùng `FakeGhnClient`): endpoint tra cứu chờ nghiệm thu sandbox (mục 5).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Bảng `shipment_events` | `shipment-events-migration.e2e-spec.ts:31` TC-SHP-014; `shipment-event.model.spec.ts` | test DB | ✅ | `evidence/128-ghn-status-reconciliation/e2e/AC01/` |
| AC02 | Chuyển hợp lệ, khử trùng lặp, mâu thuẫn, chạy chồng | `ghn-webhook.e2e-spec.ts:71` TC-SHP-015, `:118` TC-SHP-018; `shipment-status.e2e-spec.ts:153` TC-SHP-023, `:170` TC-SHP-024, `:186` TC-SHP-025; `shipment-events-race.e2e-spec.ts:64` TC-SHP-032; `shipment-outcome.spec.ts` | app + worker, đơn COD | ✅ | `evidence/128-ghn-status-reconciliation/e2e/AC02/` |
| AC03 | Đối soát, backoff, cảnh báo, `creation_unknown` | `shipment-reconciliation.e2e-spec.ts:92` TC-SHP-027, `:113` TC-SHP-028, `:126` TC-SHP-029, `:141` TC-SHP-030, `:160` TC-SHP-031; `shipment-polling.service.spec.ts` | `FakeGhnClient` lỗi tra cứu | ✅ | `evidence/128-ghn-status-reconciliation/e2e/AC03/` |
| AC04 | Sự cố gắn Cờ, đơn không kẹt | `shipment-status.e2e-spec.ts:125` TC-SHP-021, `:137` TC-SHP-022 | `lost`, `damage`, `cancel` | ✅ | `evidence/128-ghn-status-reconciliation/e2e/AC04/` |
| AC05 | COD T11/T12 cùng giao dịch | `shipment-status.e2e-spec.ts:99` TC-SHP-019, `:112` TC-SHP-020, `:201` TC-SHP-026 | xoá Khoản thu để thử rollback | ✅ | `evidence/128-ghn-status-reconciliation/e2e/AC05/` |
| AC06 | Secret header, 401 khi sai | `ghn-webhook.e2e-spec.ts:99` TC-SHP-016, `:113` TC-SHP-017; `ghn-webhook-secret.guard.spec.ts` | secret của `vitest.config.e2e.ts` | ✅ | `evidence/128-ghn-status-reconciliation/e2e/AC06/` |

Evidence index: `evidence/128-ghn-status-reconciliation/INDEX.md`. Look first: `test/system/shipment-status.e2e-spec.ts` và `src/modules/checkout/services/shipment-event-application.service.ts`.

### Verification

Gate: `.delivery/128-ghn-status-reconciliation/logs/gate/verify/summary.md` (GATE GREEN, 14 bước), `.delivery/128-ghn-status-reconciliation/verification.json`. Ngoài gate, sau vòng review: `npm test` 136 file / 1334 test, `npm run test:e2e` 88 file / 749 test, đều xanh; e2e lần đầu đỏ đúng TC-OBX-014 (`test/system/outbox.e2e-spec.ts:173` so mọi lịch của hàng đợi, nay có thêm hai job checkout) → test chỉ so lịch của outbox, 14/14 xanh.

- Real API: không chạy (sandbox cần token của người dùng).
- Không ngoại lệ được chấp nhận, không test đỏ có sẵn.
- Ô `PASS` traceability ghi khi đóng Ticket: `.delivery/128-ghn-status-reconciliation/traceability-pass.md`.

## 3. External requests

Không có.

## 4. Code review

How it ran (`check-report` needs every row; one line each):

| | |
| --- | --- |
| Base | `HEAD` 568c501e (chưa commit code của ticket) |
| Diffs | `review-standards.diff` 69 file / 3685 dòng; `review-spec.diff` 36 file / 1756 dòng |
| Mode | parallel: hai worker mới; delta sau G2: main, hai lượt |
| Standards sources | `CONTRIBUTING.md`, `docs/canonical/conventions/`, `docs/canonical/testing/`, `docs/agents/code-review.md` |
| Spec inputs | spec, plan, ticket, `openapi.json`, `check-ac-trace`; `userRequested` rỗng |
| Mechanical checks | check-state, check-test-design (6 AC), check-ac-trace, check-scope (73 planned, 0 shared) OK; cap:boundaries GREEN |
| Rounds | 1: sửa P1, P2, S1/P6, P7; `review-r1` GATE GREEN. Sau G2: R1 (`delivered_at` từ `Time` GHN), gate `g2-r1` |

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | important | `shipment-event-application.service.ts:55` | chống áp dụng hai lần chỉ có test fake | prisma-conventions: row lock cần e2e | fixed: TC-SHP-032 |
| S2–S5 | nit | `shipment-reconciliation.service.spec.ts:34`, `ghn-webhook.controller.ts:29`, `ghn-webhook-secret.guard.spec.ts:18`, `ghn-client.port.ts:25` | fake ép kiểu; body không DTO (có chủ ý); mã BR-SHP-06 mượn; lỗi ngoài bộ chung | strategy.md; api-rules R1; module-architecture §5 | reported: tiền lệ hoặc có chủ ý |
| S6 | nit | `shipment-polling.service.ts:108` | lỗi không tạm thời dừng cả lượt | — | reported: gap R3 |
| S7, S8 | pre_existing | `shipment-event-application.service.ts:56`; `openapi.json` | `throw new Error`; 429 tự thêm | §5; api-rules R8 | reported |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `bullmq-job-queue.ts:40` | hàng đợi outbox concurrency 1: lượt Đối soát dài giữ chân bàn giao; Q16 ghi queue mới | AC03, Q16 | fixed: hạn 60 giây, Q16 sửa |
| P2 | possibly wrong | `shipment-polling.service.ts:71` | 400 cho mã đã biết tra lại mãi | AC03, Q12 | fixed: ngừng + log, có test |
| P3 | possibly wrong | `shipment-polling.model.ts` | mốc 24 giờ đặt lại khi `recordPoll` | AC03, Q2 | reported: chỉ chốt muộn |
| P4 | possibly wrong | `shipment-event-application.service.ts` | `delivered_at` = lúc áp dụng | AC05, Q9 | fixed sau G2 (gap R1) |
| P5 | possibly wrong | `fulfillment.service.ts:96` | `cancel` giữa gọi GHN và ghi `CANCELLED` bị gắn Cờ | AC04, Q14 | gap R2 |
| P6 | missing | `shipment-event-application.service.spec.ts:205` | chạy chồng chỉ test fake | AC02 | fixed cùng S1 |
| P7 | possibly wrong | `shipment-event.model.ts:21` | ghi 24 mã, thực 23 | AC02, Q1 | fixed |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `shipment-events-migration.e2e-spec.ts:32` | yes | cột, UK, index, CHECK, FK |
| AC02 | `ghn-webhook.e2e-spec.ts:78`, `:118`; `shipment-status.e2e-spec.ts:153`–`:186`; `shipment-events-race.e2e-spec.ts:64` | yes | một lần, không lùi, thử lại, chạy chồng |
| AC03 | `shipment-reconciliation.e2e-spec.ts:92`–`:160`; `shipment-polling.service.spec.ts` | yes với fake GHN | endpoint thật: rủi ro 1 |
| AC04 | `shipment-status.e2e-spec.ts:125`, `:137` | yes | một Cờ, đơn giữ `SHIPPING` |
| AC05 | `shipment-status.e2e-spec.ts:99`, `:112`, `:201` | yes | `delivered_at` = `Time` GHN, COD, rollback |
| AC06 | `ghn-webhook.e2e-spec.ts:99`, `:109` | yes | 401 không lưu |

### 4.4 Scope

`check-scope`: SCOPE OK, 73 file theo plan, 0 file dùng chung. Thêm sau G1, đã ghi vào plan: `api-tags.ts`, `vitest.config.e2e.ts`, port `RecurringJobs` (thay queue mới của Q16), `03-api.md`, `05-auth-security.md`, `outbox.e2e-spec.ts` (TC-OBX-014), `shipment-events-race.e2e-spec.ts` (S1).

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-24 | G2 R1: `delivered_at` = `Time` GHN | `shipment-event-application.service.ts`, `shipment-event.model.ts` | TC-SHP-019 |

### 4.6 Review gaps

| # | Gap | Touches (AC id / behavior / safety / none; keep these words) | Recommendation | Decision (user, date: answer; "not asked: reason" only for none) |
| --- | --- | --- | --- | --- |
| R1 | `delivered_at` là lúc worker áp dụng (trễ dưới 1 phút, tới 24 giờ khi thử lại hoặc Đối soát bắt được), không phải `Time` GHN; T13 tính 7 ngày từ đây | AC05 | Dùng `Time` GHN | người dùng, 2026-12-24: thời điểm GHN báo; đã sửa |
| R2 | Callback `cancel` giữa lúc gọi GHN huỷ và ghi `CANCELLED` bị gắn Cờ dù hệ thống tự huỷ | behavior | Chấp nhận: khoảng hở dưới 1 giây, Staff đóng Cờ | người dùng, 2026-12-24: chấp nhận, ghi rủi ro |
| R3 | Lỗi không tạm thời ở một Vận đơn dừng cả lượt Đối soát | behavior | Chấp nhận: job thất bại có log; bắt từng Vận đơn khi gặp | người dùng, 2026-12-24: chấp nhận, ghi rủi ro |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Endpoint tra cứu GHN, `updated_date` và thân lỗi 400 chưa thử với GHN thật | medium | nghiệm thu sandbox |
| 2 | Header `x-ghn-webhook-secret` phải cấu hình ở GHN Developer Portal và `GHN_WEBHOOK_SECRET` ở môi trường, thiếu thì mọi callback 401 | medium | vận hành khi deploy |
| 3 | Q15: chưa phát outbox `shipment-delivered`/`returned-to-sender`/`shipment-exception` (processor ném lỗi khi không có consumer); `fulfillment.shipment-created` (Ticket 32) chưa có consumer nên thành `FAILED` | low | Ticket 35 |
| 4 | Vận đơn ngừng Đối soát (10 lỗi liên tiếp hoặc 400) không tự bật lại; webhook vẫn cập nhật | low | vận hành (log) |
| 6 | Gap R2, R3 (mục 4.6) | low | người dùng chấp nhận (G2) |
| 5 | Tài liệu lỗi thời ngoài ticket: `fulfillment.md` §6, `12-configuration.md` (`PUBLIC_API_URL`), `handbook-mapping.md` | low | dọn tài liệu |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| Không có (chỉ DB test local `_test`, spec tự dọn) | 2026-12-24 | — | — |

## 7. Re-run

```bash
bash scripts/test-db-sync.sh
npx vitest run src/modules/fulfillment src/modules/checkout src/infrastructure/outbox src/infrastructure/queue
npx vitest run --config ./vitest.config.e2e.ts test/system/shipment-events-migration.e2e-spec.ts test/shared/fulfillment/ghn-webhook.e2e-spec.ts test/system/shipment-status.e2e-spec.ts test/system/shipment-reconciliation.e2e-spec.ts test/system/shipment-handover.e2e-spec.ts test/system/shipment-events-race.e2e-spec.ts test/system/outbox.e2e-spec.ts
"$USERPROFILE/.agents/skills/delivering-tickets/bin/dt" collect-evidence --key 128-ghn-status-reconciliation --results .delivery/128-ghn-status-reconciliation/logs/e2e.json
```
