# 33-staff-order-operations: Plan

Spec: [33-staff-order-operations-spec.md](33-staff-order-operations-spec.md) (quyết định: mục 5). Mode: full.

Luật: prisma-conventions (chỉ thêm cột nullable và index vào `orders`; không bảng mới; index partial viết tay; sửa 11-database); module-architecture §7 không cạnh mới, §9 luật 5 (checkout chỉ import `fulfillment.service.js`, `payment.service.js`); strategy *Tên test* (mã luật đầu tên), e2e route ở `test/admin/checkout/`, e2e có worker ở `test/system/`; mỗi dòng lỗi của bảng API một e2e; `checkout-worker.module.ts` và `RecurringJobs` đổi nên chạy thêm `outbox.e2e-spec.ts` và các spec `test/system/` khởi động worker; traceability BR-VCH-07, BR-ORD-05, BR-ORD-10, BR-ORD-11, T6–T9, T13/T14, BR-SHP-08, BR-VCH-08 (T14) có test PASS.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC05 | schema, migration, Cờ (model, repo, service, route) | `order-flag-resolution.service.spec.ts`, `prisma-order-flag.repository.spec.ts`, `admin-orders.service.spec.ts` | TC-SOPS-001..004 | — |
| S2 | AC02, AC03, AC04 | bảng chuyển, `staff-order-transitions`, job T13, consumer huỷ Vận đơn | `order-transitions.spec.ts`, `staff-order-transitions.service.spec.ts`, `order-completion.service.spec.ts`, `shipment-cancellation.service.spec.ts` | TC-SOPS-005..011, 017, 018 | S1 |
| S3 | AC06, AC07, AC08 | sửa liên hệ, `hasShipmentInProgress`, tài liệu | `order-contact.model.spec.ts`, `order-contact.service.spec.ts`, `fulfillment.service.spec.ts` | TC-SOPS-012..016 | S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | order-flag.model.ts, order-flag.repository.ts, prisma-order-flag.repository.ts, order-flag-resolution.service.ts, admin-order.model.ts, admin-orders.service.ts, prisma-admin-order.repository.ts, admin-order-query.dto.ts, admin-order-response.dto.ts, admin-order-response.mapper.ts, admin-orders.controller.ts, checkout.module.ts, openapi.json, business-errors.ts, in-memory-order-flag.repository.ts (thay 3 fake trùng trong `checkout.spec.ts`, `handover-completion.service.spec.ts`, `shipment-event-application.service.spec.ts`), order-handover.service.spec.ts, admin-order-operations.e2e-spec.ts | `flag`, `openFlags`, route gỡ Cờ | — | 400, 401, 403, 404, 409 |
| AC05 | schema.prisma, enums.prisma, 20270101090000_staff_order_operations/migration.sql, staff-order-operations-migration.e2e-spec.ts, prisma-admin-order.repository.ts | partial index `contact_phone`; cột và index của AC03, AC04 cùng migration | — | — |
| AC02 | staff-order-transitions.service.ts, order-flag-resolution.service.ts, order-contact.service.ts | audit cùng giao dịch | — | — |
| AC03 | order-transitions.ts, staff-order-transitions.service.ts, buyer-order.model.ts, checkout.model.ts, admin-order.repository.ts, staff-order-action.dto.ts, checkout-prisma.ts, shipment-incident.service.ts (phần riêng của T14), order-event.model.ts, payment.service.ts (chú thích), shipment-cancellation.service.ts, shipment-outcome.ts (GHN báo huỷ cho đơn đã huỷ không gắn Cờ mới), checkout.module.ts, checkout-worker.module.ts, fulfillment.service.ts, staff-order-operations.e2e-spec.ts, admin-order-operations.e2e-spec.ts, staff-order-transition-race.e2e-spec.ts, admin-orders.e2e-spec.ts | T14 (Q4–Q8) | — | 400, 409 |
| AC04 | order-completion.service.ts, order-transitions.ts, admin-order.repository.ts, prisma-admin-order.repository.ts, checkout-worker.module.ts | job `checkout.complete-delivered-orders` (Q9–Q11) | — | một đơn lỗi không chặn đơn khác |
| AC06 | order-contact.model.ts, order-contact.repository.ts, prisma-order-contact.repository.ts, order-contact.service.ts, order-contact.dto.ts, checkout.module.ts, shipment-handover-race.e2e-spec.ts, fulfillment.service.ts, shipment.model.ts, admin-orders.controller.ts | PATCH (Q12–Q14) | — | 400, 401, 403, 404, 409 |
| AC07 | admin-order-operations.e2e-spec.ts | chỉ test | — | — |
| AC08 | order-contact.service.ts, ordering.md, fulfillment.md, payments.md, pricing.md, 04-data-flows.md, 11-database.md, 03-api.md, 08-operations.md, traceability.md, map.md, plan/README.md, prisma-index.md, 34-returns-refunds.md, 33-staff-order-operations.md, đổi link khi đóng Ticket: 116-personal-data-access-logs.md, 32-ghn-fulfillment.md, 52-after-delivery-rules-design.md, 53-staff-cod-order-operations.md, 89-back-office-audit-and-settings.md, 106-buyer-cancellation-online.md | audit; tài liệu | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| src/common/errors/business-errors.ts | `code` lỗi chỉ khai ở đây (ADR 0025) | chỉ thêm 2 mã | `ErrorResponseDto`, OpenAPI |

## 2. Tests per AC

Test design: `.delivery/33-staff-order-operations/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `order-flag-resolution.service.spec.ts`: gỡ, đơn lạ, Cờ của đơn khác, đã gỡ; `prisma-order-flag.repository.spec.ts`: chỉ Cờ mở; `admin-orders.service.spec.ts`: `openFlags`<br>TC-SOPS-001: lọc từng loại, Cờ đã gỡ không tính, loại lạ 400; TC-SOPS-002: gỡ ghi người và lúc; TC-SOPS-003: 400, 401, 403, 404, 409 | — | — | — |
| AC05 | `prisma-admin-order.repository.spec.ts`: `status` là hằng trong SQL<br>TC-SOPS-004: migration có partial index, cột, CHECK; `EXPLAIN` dùng partial index; TC-SORD-005 (đã có): đếm đơn khác cùng SĐT, không chặn xác nhận | — | — | — |
| AC02 | `staff-order-transitions.service.spec.ts`: audit T14<br>TC-SOPS-005: gỡ Cờ, T14, sửa liên hệ đều có audit đúng người, trước/sau | — | — | — |
| AC03 | `order-transitions.spec.ts`: T14 chỉ STAFF, COD, `SHIPPING`; mọi cặp ngoài bảng bị từ chối; `staff-order-transitions.service.spec.ts`: bảng quyết định Cờ × `goods`; `shipment-cancellation.service.spec.ts`<br>TC-SOPS-006: T14 hai lựa chọn, không cộng tồn, không trả lượt, huỷ Khoản thu, gỡ Cờ; TC-SOPS-007: 400, 409; TC-SOPS-008: worker huỷ ở GHN; TC-SOPS-009: hai T14 đồng thời một lần; TC-SOPS-017: GHN đã báo giao thì 409 rồi T11; TC-SOPS-018: GHN không cho huỷ → Cờ mới | — | — | — |
| AC04 | `order-completion.service.spec.ts`: biên 7 × 24 giờ, một đơn lỗi<br>TC-SOPS-010: thiếu 1 ms giữ, đủ thì `COMPLETED`, `completed_at`, lịch sử T13; TC-SOPS-011: hai lượt chạy chồng một lần | — | — | — |
| AC06 | `order-contact.model.spec.ts`: trạng thái × Vận đơn; `order-contact.service.spec.ts`; `fulfillment.service.spec.ts`: từng trạng thái Vận đơn<br>TC-SOPS-012: sửa ở ba trạng thái; TC-SOPS-013: 400 trường cấm, body rỗng, 401, 403, 404; TC-SOPS-014: 409 không đổi gì | — | — | — |
| AC07 | TC-SOPS-015: số A hết lượt dù đơn đã sửa sang B; số B còn lượt | — | — | — |
| AC08 | `order-contact.service.spec.ts`: chỉ trường đổi; không đổi thì không ghi<br>TC-SOPS-016: hai lần sửa hai dòng, gửi lại không thêm | — | — | — |

## 3. Test data (capability `real-api`)

Tắt. `CodOrderFixtures`, `VoucherFixtures`, `FakeGhnClient`, `FakeClock`; DB test của worktree (`.env.test`), đồng bộ bằng `scripts/test-db-sync.sh`.

## 6. Test → evidence map

`evidence-map.json`: TC-SOPS-001..018 → AC theo bảng 2.
