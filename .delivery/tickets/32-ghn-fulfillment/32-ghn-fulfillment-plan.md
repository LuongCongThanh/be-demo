# 32-ghn-fulfillment: Plan

Spec: [32-ghn-fulfillment-spec.md](32-ghn-fulfillment-spec.md). Mode: full.

Luật: prisma-conventions (`created_at`/`updated_at` cả `order_flags`, `@@map` số nhiều); module-architecture §7 không thêm cạnh (`checkout ──> fulfillment, inventory` đã có), §9 luật 5 (chỉ import `fulfillment.module.js`, `fulfillment.service.js`); strategy *Tên test* (mã luật đầu tên), port GHN có fake; e2e route ở `test/admin/checkout/`; traceability BR-INV-10, T10, mục 4.5, BR-SHP-05, BR-SHP-07 ghi 32 nên mỗi dòng có test PASS. Đổi tên migration sau lần rebase cuối nếu `dev` có migration mới hơn.

Thiết kế: `FulfillmentService.createShipment` gọi GHN ngoài giao dịch, tự ghi trạng thái, idempotent; T10 lỗi thì outbox chạy lại. Seam mới: port `GhnClient` (HTTP, fake).

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC04, AC06 | schema, migration, `fulfillment` (shipment, GHN), `order-handover.service.ts`, `handover-completion.service.ts`, worker | `shipment-creation.service.spec.ts`, `ghn-http.client.spec.ts`, `fulfillment.service.spec.ts`, `order-transitions.spec.ts`, `inventory.service.spec.ts` | TC-SHP-001..006, TC-SHP-009..011 | — |
| S2 | AC05, AC07 | `shipment-creation.service.ts`, `handover-completion.service.ts`, `staff-order-transitions.service.ts`, tài liệu | `shipment-creation.service.spec.ts`, `staff-order-transitions.service.spec.ts` | TC-SHP-007, TC-SHP-008, TC-SHP-012, TC-SHP-013 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | schema.prisma, enums.prisma, identity.prisma, 20261224120000_order_flags_shipments/migration.sql, order-flag.model.ts, order-flag.repository.ts, prisma-order-flag.repository.ts, order-flags-shipments-migration.e2e-spec.ts, cod-order-fixtures.ts | bảng `order_flags`, enum `OrderFlagType`, partial IX (Q9) | — | — |
| AC02 | shipment.model.ts, shipment.repository.ts, prisma/prisma-shipment.repository.ts, prisma/prisma-administrative-unit.repository.ts (tách `data/` theo công nghệ), in-memory-shipment.repository.ts | bảng `shipments`, UK `order_id`, UK `ghn_order_code`, IX `(status, updated_at)`, không `creation_input` (Q13) | — | — |
| AC03 | ghn-client.port.ts, ghn/ghn-http.client.ts, fake-ghn-client.ts, recording-outbox.ts, shipment-creation.service.ts, fulfillment.service.ts, fulfillment.module.ts, order-handover.service.ts, handover-completion.service.ts, admin-order.model.ts, admin-order.repository.ts, prisma-admin-order.repository.ts, admin-orders.service.spec.ts, checkout-worker.module.ts, checkout.module.ts, admin-orders.controller.ts, worker.module.ts, env.validation.ts, business-errors.ts, .env.example, create-test-worker.ts, order-handover.e2e-spec.ts, openapi.json | route 202, `requestHandover` + outbox `fulfillment.handover-requested`, payload GHN 2 cấp (Q5, Q10–Q12, Q15, Q18) | — | 404; 409 `invalid_transition`, `shipment_in_progress` |
| AC04 | order-transitions.ts, inventory.service.ts, shipment-handover.e2e-spec.ts | T10 SYSTEM; `clearAwaitingDispatch`; outbox `fulfillment.shipment-created` (Q19) | — | — |
| AC05 | shipment-creation.service.ts, handover-completion.service.ts, shipment-handover.e2e-spec.ts | 4xx → `creation_failed` + Cờ; còn lại `creation_unknown` + ném lỗi (Q8) | — | — |
| AC06 | fulfillment.service.ts, shipment-handover-race.e2e-spec.ts | bàn giao lại chỉ từ `creation_failed`, dùng lại dòng (Q17) | — | 409 `shipment_in_progress` |
| AC07 | staff-order-transitions.service.ts, handover-completion.service.ts, check-traceability.ts, check-traceability.spec.ts, modules/fulfillment.md, ordering.md, inventory.md, payments.md, 11-database.md, 12-configuration.md, 03-api.md, 04-data-flows.md, 0013-checkout-must-match-confirmed-quote.md, traceability.md, plan/README.md, 32-ghn-fulfillment.md, 25-mvp-commerce-end-to-end.md, 33-staff-order-operations.md, 35-order-notifications.md, 128-ghn-status-reconciliation.md, 129-ghn-ward-mapping-admin.md, 130-ghn-live-shipping-fee.md | guard T9; GHN cancel + Cờ `shipment_exception` (Q14); tài liệu theo code và theo Q1–Q6 | — | 409 `shipment_creation_pending` |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| src/worker.module.ts | consumer chạy trong tiến trình worker | thêm `CheckoutWorkerModule` và các module global mà `InventoryModule` cần (như `AppModule`) | `src/worker.ts`, `test/support/create-test-worker.ts` |
| test/support/create-test-worker.ts | spec cần thay GHN bằng fake | tham số tuỳ chọn, không truyền thì như cũ | `test/system/outbox*.e2e-spec.ts` |

## 2. Tests per AC

Test design: `.delivery/32-ghn-fulfillment/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `prisma-order-flag.repository.spec.ts`: ghi loại, `details`<br>TC-SHP-001: cột, enum, partial IX | — | — | — |
| AC02 | `prisma-shipment.repository.spec.ts`: upsert chỉ từ `creation_failed`<br>TC-SHP-002: UK `order_id`, `ghn_order_code` | — | — | — |
| AC03 | `shipment-creation.service.spec.ts`: COD = Tổng tiền, online 0, 19.999/20.000/20.001 g, địa chỉ 2 cấp; `ghn-http.client.spec.ts`: path, header, body<br>TC-SHP-003: 202, `creating`, sự kiện chỉ ID; TC-SHP-004: 404, 409, 403 | — | — | — |
| AC04 | `order-transitions.spec.ts`: T10 chỉ SYSTEM; `inventory.service.spec.ts`: xoá Hàng chờ xuất, Tồn kho giữ nguyên<br>TC-SHP-005: `SHIPPING`, lịch sử T10; TC-SHP-006: chạy lại không chuyển lần hai | — | — | — |
| AC05 | `shipment-creation.service.spec.ts`: bảng quyết định<br>TC-SHP-007: 400 → `PACKING`, một Cờ; TC-SHP-008: timeout → `creation_unknown`, không Cờ | — | — | — |
| AC06 | `fulfillment.service.spec.ts`: bàn giao lại chỉ từ `creation_failed`<br>TC-SHP-009: cùng dòng, cùng mã; TC-SHP-010: 409; TC-SHP-011: đồng thời → một Vận đơn | — | — | — |
| AC07 | `staff-order-transitions.service.spec.ts`: T9 từ chối khi đang tạo<br>`check-traceability.spec.ts`: TC-TRACE-013 mã `Mục 4.5` tính như mã luật (để dòng traceability Mục 4.5 ghi PASS được)<br>TC-SHP-012: 409 `shipment_creation_pending`; TC-SHP-013: đơn đã huỷ → GHN huỷ, Cờ | — | — | — |

## 3. Test data (capability `real-api`)

Tắt. Dùng `cod-order-fixtures.ts` và fake GHN.

## 6. Test → evidence map

`evidence-map.json`: TC-SHP-001..013 → AC theo bảng 2.
