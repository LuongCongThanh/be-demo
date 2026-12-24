# 128-ghn-status-reconciliation: Plan

Spec: [128-ghn-status-reconciliation-spec.md](128-ghn-status-reconciliation-spec.md). Mode: full.

Luật: prisma-conventions (`shipment_events` có `created_at`/`updated_at`, `@@map` số nhiều; sửa 11-database theo); module-architecture §7 thêm dùng cạnh `checkout ──> payment` trong worker (cạnh đã có), không cạnh mới; §9 luật 5 (checkout chỉ import `fulfillment.module.js`, `fulfillment.service.js`, `payment.module.js`, `payment.service.js`); strategy *Tên test* (mã T11, T12, BR-SHP-06, BR-SHP-08, Mục 4.2 đầu tên), port GHN có fake, e2e webhook ở `test/shared/fulfillment/`; traceability T11–T14, Mục 4.1/4.2, BR-SHP-05/06, BR-SHP-07/08 ghi 128 nên mỗi phần của 128 có test PASS (tách dòng như 32); API lỗi: một e2e cho mỗi dòng lỗi (400, 401). Đổi tên migration sau lần rebase cuối nếu `dev` có migration mới hơn.

Thiết kế: `fulfillment` lưu sự kiện (webhook, Đối soát), cập nhật `shipments.status`/`last_event_at` theo sự kiện mới nhất; sự kiện chỉ đổi Vận đơn đặt `applied_at` ngay. Sự kiện cần đổi đơn (giao, hoàn, sự cố, tự huỷ) được worker `checkout` áp dụng: khoá đơn, quyết định bằng hàm thuần, T11/T12/Cờ + `payment` + `fulfillment.settleShipmentEvent` một giao dịch. Job định kỳ đăng ký qua port mới `RecurringJobs` trên hàng đợi outbox (mỗi hàng đợi chỉ một `process`). Cảnh báo = log lỗi khoá cố định (Q17).

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC06 | schema, migration, `fulfillment` (model sự kiện, repo, controller, guard), env | `shipment-event.model.spec.ts`, `ghn-webhook-secret.guard.spec.ts`, `prisma-shipment-event.repository.spec.ts` | TC-SHP-014, TC-SHP-016, TC-SHP-017 | — |
| S2 | AC02, AC04, AC05 | `RecurringJobs`, `order-transitions.ts`, `shipment-event-application.service.ts`, `payment` trong worker | `order-transitions.spec.ts`, `shipment-outcome.spec.ts`, `outbox-worker.service.spec.ts`, `shipment-event-application.service.spec.ts` | TC-SHP-015, TC-SHP-018..026 | S1 |
| S3 | AC03 | GHN tra cứu, `shipment-reconciliation*.service.ts`, `handover-completion.service.ts`, tài liệu | `ghn-http.client.spec.ts`, `shipment-reconciliation.service.spec.ts` | TC-SHP-027..031 | S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | schema.prisma, enums.prisma, 20261224150000_shipment_events/migration.sql, shipment-event.model.ts, shipment-event.repository.ts, prisma/prisma-shipment-event.repository.ts, shipment-events-migration.e2e-spec.ts, cod-order-fixtures.ts | bảng `shipment_events`, enum `ShipmentEventSource`, `shipments.poll_attempts`/`next_poll_at`, `orders.delivered_at` (Q9, Q12, Q20) | — | — |
| AC06 | api/controllers/ghn-webhook.controller.ts, api/dto/ghn-webhook.dto.ts, api/guards/ghn-webhook-secret.guard.ts, shipment-event.service.ts, fulfillment.service.ts, fulfillment.module.ts, shipment.repository.ts, prisma/prisma-shipment.repository.ts, env.validation.ts, .env.example, api-tags.ts, vitest.config.e2e.ts, openapi.json, ghn-webhook.e2e-spec.ts | `POST /webhooks/ghn`, `@SkipThrottle`, khớp `OrderCode` (Q5–Q7) | — | 400; 401 |
| AC02 | recurring-job.port.ts, recurring-job-registry.service.ts, test/system/outbox.e2e-spec.ts (TC-OBX-014 chỉ so lịch của outbox), test/system/shipment-events-race.e2e-spec.ts, outbox-worker.service.ts, in-memory-shipment-event.repository.ts, outbox-worker.module.ts, shipment-outcome.ts, shipment-event-application.service.ts, checkout-worker.module.ts, shipment-status.e2e-spec.ts | áp dụng mỗi phút, tới sớm/mâu thuẫn/đã qua, backoff, ngừng + log (Q3, Q4, Q10, Q11, Q15, Q16); `create-test-worker.ts` không cần đổi: job định kỳ chạy trên hàng đợi outbox | — | — |
| AC04 | shipment-outcome.ts, shipment-event-application.service.ts | Cờ `shipment_exception` `{ reason: ghn_status }`, đơn giữ `SHIPPING` (Q13, Q14) | — | — |
| AC05 | order-transitions.ts, admin-order.repository.ts, prisma-admin-order.repository.ts, admin-order.model.ts, shipment-event-application.service.ts | T11 (+`delivered_at`), T12 SYSTEM COD+ONLINE; `markCodCollected`/`cancelCodReceivable` (Q8, Q18) | — | — |
| AC03 | ghn-client.port.ts, ghn/ghn-http.client.ts, fake-ghn-client.ts, in-memory-shipment.repository.ts, shipment.repository.ts, prisma-shipment.repository.ts, shipment-polling.model.ts, shipment-polling.service.ts (fulfillment), shipment-creation.service.ts, fulfillment.service.ts, fulfillment.module.ts, shipment-reconciliation.service.ts (checkout), checkout-worker.module.ts, handover-completion.service.ts, shipment-reconciliation.e2e-spec.ts, fulfillment.md, ordering.md, payments.md, 03-api.md, 05-auth-security.md, 11-database.md, 12-configuration.md, 08-operations.md, 04-data-flows.md, strategy.md, traceability.md, map.md, plan/README.md, 128-ghn-status-reconciliation.md | Đối soát 15 phút; `creation_unknown` (Q2); backoff/ngừng (Q12); tài liệu (Q19) | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| src/infrastructure/outbox/outbox-worker.service.ts, outbox-worker.module.ts | job định kỳ cần `process` của hàng đợi outbox; hàng đợi thứ hai đụng `JobQueueOptions` của test | không job đăng ký → như cũ | `src/worker.ts`, `test/system/outbox*.e2e-spec.ts` |
| test/support/create-test-worker.ts | spec cần thay GHN tra cứu | không truyền thì như cũ | `test/system/*.e2e-spec.ts` |

## 2. Tests per AC

Test design: `.delivery/128-ghn-status-reconciliation/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `prisma-shipment-event.repository.spec.ts`: lưu trùng trả `false`<br>TC-SHP-014: cột, enum, UK `(shipment_id, dedup_key)`, cột mới `shipments`, `orders` | — | — | — |
| AC06 | `ghn-webhook-secret.guard.spec.ts`: đúng, sai, khác độ dài, thiếu header, thiếu env<br>TC-SHP-016: sai/thiếu secret → 401, không lưu; TC-SHP-017: thiếu `OrderCode`/`Status`/`Time` → 400 | — | — | — |
| AC02 | `shipment-event.model.spec.ts`: bảng 23 mã, khoá, backoff; `shipment-outcome.spec.ts`: bảng quyết định; `outbox-worker.service.spec.ts`: lịch job đăng ký<br>TC-SHP-015: webhook 200, gửi lại lưu một lần; TC-SHP-018: OrderCode lạ → 200, không lưu; TC-SHP-023: tới sớm rồi áp dụng sau T10; TC-SHP-024: mâu thuẫn chỉ log; TC-SHP-025: 10 lần → ngừng, log; TC-SHP-032: hai lượt chạy chồng chỉ một T11 (`test/system/shipment-events-race.e2e-spec.ts`, review S1) | — | — | — |
| AC04 | TC-SHP-021: `lost` → Cờ, `SHIPPING`, Vận đơn `EXCEPTION`, lặp một Cờ; TC-SHP-022: `cancel` sau `cancelShipment` bỏ qua, `cancel` lạ → Cờ | — | — | — |
| AC05 | `order-transitions.spec.ts`: T11/T12 chỉ SYSTEM; `shipment-event-application.service.spec.ts`: COD gọi payment<br>TC-SHP-019: `delivered` → `DELIVERED`, `delivered_at` = `Time` GHN (G2 R1), `collected`; TC-SHP-020: `return` → `RETURNED_TO_SENDER`, `cancelled`, `returned` sau đó không đổi; TC-SHP-026: thiếu Khoản thu → rollback, sự kiện chờ | — | — | — |
| AC03 | `ghn-http.client.spec.ts`: path, 400 → không có, 403 → từ chối, 5xx → tạm; `shipment-reconciliation.service.spec.ts`: 23h59/24h, hạn 60 giây; `shipment-polling.service.spec.ts`: 400 cho mã đã biết → ngừng, quá hạn không tra (review P1, P2)<br>TC-SHP-027: Đối soát ghi sự kiện, T11; TC-SHP-028: `creation_unknown` thấy → `SHIPPING`; TC-SHP-029: không thấy <24h giữ, ≥24h → `creation_failed` + Cờ; TC-SHP-030: lỗi tạm → backoff, 10 lần → ngừng + log; TC-SHP-031: 403 → ngừng + log | — | — | — |

## 3. Test data (capability `real-api`)

Tắt. `cod-order-fixtures.ts` (đơn COD `SHIPPING`, Khoản thu `pending`), `FakeGhnClient` (trạng thái theo mã), `FakeClock`; secret test trong `.env.test`.

## 6. Test → evidence map

`evidence-map.json`: TC-SHP-014..031 → AC theo bảng 2.
