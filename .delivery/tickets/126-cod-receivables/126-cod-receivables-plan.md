# 126-cod-receivables: Plan

Spec: [126-cod-receivables-spec.md](126-cod-receivables-spec.md) (decisions and questions: spec section 5). Mode: full.

Mẫu: đổi trạng thái bằng một `UPDATE` có điều kiện `status = 'PENDING'` như `releaseReservations` (Ticket 88); checkout gọi `PaymentService` như gọi `InventoryService`, trong `TransactionRunner.run()` của caller. Migration viết tay (CHECK, backfill, tự kiểm số dòng); test backfill chạy `migration.sql` trong giao dịch rồi ROLLBACK như `product-offerings-migration.e2e-spec.ts`.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC04, AC05, AC07 | migration, `schema.prisma`, `enums.prisma`, model/port/adapter `payment`, `PaymentService` (ba hàm), `payment.module.ts`, `checkout.module.ts` import `PaymentModule` (để test S1 lấy được `PaymentService`), dọn `cod_collections` trong fixture và 8 spec | `payment.service.spec.ts` | TC-COD-001, 007, 008, 009 | — |
| S2 | AC02, AC03, AC06, AC08, AC09 | `checkout.module.ts`, `place-cod-order.service.ts`, `buyer-orders.service.ts`, `staff-order-transitions.service.ts`, tài liệu canonical, GLOSSARY | `checkout.spec.ts`, `buyer-orders.service.spec.ts`, `staff-order-transitions.service.spec.ts` | TC-COD-002..006 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | prisma/schema/schema.prisma, prisma/schema/enums.prisma, prisma/migrations/20261223110000_cod_collections/migration.sql, test/support/cod-order-fixtures.ts, test/admin/inventory/inventory-list.e2e-spec.ts, test/admin/inventory/inventory.e2e-spec.ts, test/storefront/catalog/suits.e2e-spec.ts, test/storefront/checkout/checkout-voucher.e2e-spec.ts, test/system/checkout-order-number.e2e-spec.ts, test/system/checkout-race.e2e-spec.ts, test/system/sale-price-lock-order.e2e-spec.ts | model `CodCollection` (sau `Payment`), quan hệ `Order.codCollection`, enum `CodCollectionStatus` (Q1), `created_at`/`updated_at` (Q2), UK `order_id`, FK RESTRICT (Q4), CHECK tay (Q3); spec xoá `cod_collections` trước khi xoá đơn | — | — |
| AC04 | src/modules/payment/models/cod-collection.model.ts, src/modules/payment/services/contracts/cod-collection.repository.ts, src/modules/payment/data/prisma/prisma-cod-collection.repository.ts, src/modules/payment/data/prisma/payment-prisma.ts (review r1, S6: `enumsMatchPrisma` kiểm cả `CodCollectionStatus`), src/modules/payment/services/payment.service.ts, src/modules/payment/payment.module.ts | port: `createPending`, `changeFromPending(orderId, to, collectedAt)` có điều kiện `PENDING` → `true` khi đổi, `findStatus`; `PaymentService` thêm `createCodReceivable`, `cancelCodReceivable`, `markCodCollected` (Q7, Q8); kiểm enum Prisma lúc biên dịch | — | không có dòng → `Error`; trạng thái kia → `ConflictError` |
| AC05 | prisma/migrations/20261223110000_cod_collections/migration.sql, test/system/cod-collections-migration.e2e-spec.ts, docs/supporting/plan/tasks/done/126-cod-receivables.md (`## Kết quả`: kiểm kê DB dev trước/sau) | `INSERT … SELECT` đơn COD: chưa cuối → `PENDING`, `CANCELLED` → `CANCELLED`, số tiền = `orders.total` (Q5); khối `DO` so số dòng với số đơn đủ điều kiện, lệch → `RAISE EXCEPTION`; kiểm kê DB dev trước/sau (Q10) | — | không có đơn COD → 0 dòng |
| AC07 | test/system/cod-receivable.e2e-spec.ts, test/system/cod-receivable-rollback.e2e-spec.ts (review r1, P1: TC-COD-010 đường đặt đơn thật) | rollback: khoản thu theo giao dịch của caller | — | — |
| AC02 | src/modules/checkout/services/place-cod-order.service.ts | gọi `payments.createCodReceivable({ id, total })` sau `recordUsage`, trước `idempotency.complete` (Q12) | — | lỗi → cả đơn rollback |
| AC03 | src/modules/checkout/services/buyer-orders.service.ts, src/modules/checkout/services/staff-order-transitions.service.ts, test/system/cod-receivable-rollback.e2e-spec.ts (review r1, P2: TC-COD-011 huỷ thiếu khoản thu → 500) | sau khi đổi trạng thái sang `CANCELLED` và đơn COD: `payments.cancelCodReceivable(order.id)` (Q6); sửa comment "chưa có `cod_collections`" | — | — |
| AC06 | src/modules/checkout/checkout.module.ts, docs/canonical/conventions/module-architecture-conventions.md (review r1, S1: thêm `payment` vào chiều gọi của `checkout` §7) | import `PaymentModule`; chỉ dùng `PaymentService` | — | — |
| AC08 | docs/canonical/architecture/11-database.md, docs/canonical/architecture/modules/ordering.md, docs/canonical/architecture/modules/payments.md, GLOSSARY.md | §4.7 cột thêm và CHECK, §7 bỏ `cod_collections` khỏi "Chưa có bảng" và ghi migration; ordering §2 T2/T7/T9 đã gọi; payments §3 chuyển ba hàm sang "Đã có"; mục Khoản thu COD (Q9) | — | — |
| AC09 | docs/openapi/openapi.json | không sửa; `swagger:check` không diff | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| prisma/schema/schema.prisma, prisma/schema/enums.prisma | model và enum mới phải ở đây (prisma-conventions §1) | chỉ thêm; `Order` thêm một quan hệ | mọi module qua Prisma Client; Ticket 125 sửa cùng file (rebase) |
| test/support/cod-order-fixtures.ts | FK RESTRICT chặn xoá đơn có khoản thu | thêm một `deleteMany`, không đổi hành vi | 5 spec checkout, order, data-access-log |
| src/modules/payment/services/payment.service.ts | `payment` sở hữu `cod_collections` (11-database §1) | ba hàm cũ không đổi; constructor thêm port | checkout (mới) |

## 2. Tests per AC

Test design: `.delivery/126-cod-receivables/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | cod-receivable.e2e-spec.ts: TC-COD-001 UK một khoản thu mỗi đơn; CHECK từ chối `COLLECTED` thiếu `collected_at` và số tiền âm | — | — | — |
| AC02 | payment.service.spec.ts: tạo `PENDING`, số tiền = Tổng tiền<br>checkout.spec.ts: đặt đơn gọi tạo một lần với id và tổng; Tính thử cũ → không gọi<br>checkout.e2e-spec.ts: TC-COD-002 đặt đơn COD có một dòng `PENDING` đúng tổng, replay không thêm | — | — | — |
| AC03 | payment.service.spec.ts: `PENDING` → `CANCELLED` trả `true`; `CANCELLED` → `false`; `COLLECTED` → 409; không có dòng → lỗi<br>buyer-orders.service.spec.ts, staff-order-transitions.service.spec.ts: huỷ gọi một lần; huỷ bị từ chối, xác nhận, đóng gói không gọi<br>buyer-orders.e2e-spec.ts: TC-COD-003 T7 Khách hàng<br>admin-orders.e2e-spec.ts: TC-COD-004 T7 từ `CONFIRMED`, T9 từ `PACKING`<br>cod-receivable-race.e2e-spec.ts: TC-COD-005 Khách hàng và Staff huỷ cùng lúc; TC-COD-006 hai `cancelCodReceivable` song song, đúng một `true` | — | — | — |
| AC04 | payment.service.spec.ts: `PENDING` → `COLLECTED` ghi `collectedAt` theo `Clock`; lặp → `false`; `CANCELLED` → 409<br>cod-receivable.e2e-spec.ts: TC-COD-007 trên DB thật | — | — | — |
| AC05 | cod-collections-migration.e2e-spec.ts: TC-COD-008 đơn COD mỗi trạng thái và đơn online → đúng dòng, số tiền, không dòng thừa | — | — | — |
| AC06 | checkout.spec.ts: checkout gọi `PaymentService` (không adapter `payment`) | — | — | — |
| AC07 | cod-receivable.e2e-spec.ts: TC-COD-009 lỗi sau `createCodReceivable` → 0 dòng; đối chứng commit → 1 dòng | — | — | — |
| AC08 | — (tài liệu: `step:script:conventions`, review) | — | — | — |
| AC09 | — (`step:script:swagger`, `step:lint`, `step:typecheck`, `step:tests`, `step:e2e`) | — | — | — |

## 4. Shared-environment writes (approved at G1)

| # | Action | Account | Target | Irreversible? |
| --- | --- | --- | --- | --- |
| 1 | Áp migration `20261223110000_cod_collections` (có backfill) + kiểm kê đọc trước/sau | DB local | `nestjs_demo` (DB dev ở máy) | có (gỡ bằng tay) |
| 2 | Áp migration lên DB test để chạy e2e và `migrate-drift` | DB local | DB test `nestjs_demo_test` dùng chung với worktree 125, mỗi lệnh qua khoá reset về migration của worktree 126 (Q13) | có |

## 6. Test → evidence map

`.delivery/126-cod-receivables/evidence-map.json`: TC-COD-001 → AC01; 002 → AC02; 003..006 → AC03; 007 → AC04; 008 → AC05; 009 → AC07; `step:cap:boundaries` → AC06; `step:script:conventions` → AC08; `step:script:swagger` → AC09.
