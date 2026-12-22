# 53-staff-cod-order-operations: Plan

Spec: [53-staff-cod-order-operations-spec.md](53-staff-cod-order-operations-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC04, AC08 | Quyền, bảng chuyển STAFF, `AdminOrderRepository`, `admin-orders.service.ts`, controller GET, DTO, mapper | `role-permissions.spec.ts`, `order-transitions.spec.ts`, `admin-orders.service.spec.ts` | TC-SORD-001, 002, 005, 009 | — |
| S2 | AC03, AC05, AC06, AC07 | `staff-order-transitions.service.ts`, route POST đơn lẻ và hàng loạt, `inventory.service.ts`, docs, `openapi.json` | `staff-order-transitions.service.spec.ts`, `inventory.service.spec.ts` | TC-SORD-003, 004, 006, 007, 008 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC08 | `src/security/contracts/permission.enum.ts`, `src/security/contracts/role-permissions.ts` | `OPERATIONS_ORDER_VIEW`, `OPERATIONS_ORDER_MANAGE`; thêm vào `STAFF_PERMISSIONS` | — | 403 thiếu Quyền |
| AC01 | `src/modules/checkout/models/admin-order.model.ts`, `src/modules/checkout/services/contracts/admin-order.repository.ts`, `src/modules/checkout/data/prisma-admin-order.repository.ts`, `src/modules/checkout/services/admin-orders.service.ts`, `src/modules/checkout/admin/controllers/admin-orders.controller.ts`, `src/modules/checkout/admin/dto/admin-order-query.dto.ts`, `src/modules/checkout/admin/dto/admin-order-response.dto.ts`, `src/modules/checkout/admin/mappers/admin-order-response.mapper.ts`, `src/modules/checkout/checkout.module.ts`, `src/common/swagger/api-tags.ts` | `findPage`: lọc `status`, `paymentMethod`, `placed_at` ∈ [`from`, `to`), `userId` = `customerId`; `q` khớp `order_number` (in hoa) hoặc `contact_phone` (Q7); sắp mới nhất trước; tag `Orders` | — | rỗng `data: []`; 400 query sai |
| AC02 | như AC01; `src/modules/checkout/models/order-transitions.ts`, `src/modules/checkout/data/prisma-buyer-order.repository.ts` (export select/map chi tiết dùng lại) | `findById` (đơn + `order_items` + `order_status_histories`); `actorName` qua `UserProfileService.fullNamesOf` (Q1); `staffActionsFor(status, paymentMethod)` từ bảng chuyển; rỗng khi thiếu `OPERATIONS_ORDER_MANAGE` (Q9) | — | 404 `Order not found`; 400 id không UUID |
| AC04 | như AC01 | `countOtherReturnedToSender(phone, orderId)` cho đơn COD; online `null` (Q11) | — | 0 khi không có |
| AC03 | `src/modules/checkout/services/staff-order-transitions.service.ts`, `src/modules/checkout/services/contracts/admin-order.repository.ts`, `src/modules/checkout/data/prisma-admin-order.repository.ts`, `src/modules/checkout/admin/controllers/admin-orders.controller.ts`, `src/modules/checkout/admin/dto/staff-order-action.dto.ts`, `src/modules/checkout/admin/dto/admin-order-response.dto.ts`, `src/modules/checkout/admin/mappers/admin-order-response.mapper.ts`, `src/modules/checkout/checkout.module.ts` | `transition(orderId, to, actor, reason)` trong một `TransactionRunner.run()`; bulk lặp từng id, mỗi id một transaction, gom `{ orderId, ok, status \| error }` (Q13) | — | 409 `invalid_transition`; bulk lỗi theo từng đơn |
| AC05 | như AC03; `src/modules/inventory/services/inventory.service.ts` | T7/T9 STAFF: lý do bắt buộc; `returnAwaitingDispatch(orderId, actorUserId)` (Q6), `releaseUsage`; khoản thu COD: Q5 | — | 400 thiếu lý do |
| AC06 | `src/modules/checkout/services/staff-order-transitions.service.ts`, `src/modules/checkout/checkout.module.ts` | `AuditLog.record` cùng transaction (Q12) + `addStatusChange` actor `STAFF` | — | — |
| AC07 | `src/modules/checkout/services/staff-order-transitions.service.ts`, `src/modules/checkout/data/prisma-admin-order.repository.ts` | `lockById` `FOR UPDATE` → bảng chuyển → `updateStatusIf`; 0 dòng → 409, không tác động kèm | — | 409 |

Docs (S2): `docs/canonical/architecture/modules/ordering.md` §4, §5.2; `docs/canonical/architecture/modules/inventory.md`; `docs/canonical/architecture/03-api.md` (`invalid_transition`); `docs/canonical/conventions/module-architecture-conventions.md` §7 (`checkout ──> user-profile`); `.claude/rules/module-architecture.md` (chiều gọi); `docs/canonical/testing/traceability.md` (BR-ORD-05, BR-ORD-11, đổi mã `T6–T9` thành `T6, T7, T8, T9` để `conventions:check` đọc được); `docs/openapi/openapi.json`.

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `src/security/contracts/permission.enum.ts`, `role-permissions.ts` | Quyền là danh sách chung | Quyền cũ giữ; Admin tự có | `PermissionsGuard`, mọi controller admin |
| `src/common/swagger/api-tags.ts` | tag chung | thêm một mục | Swagger, `openapi.ts` |
| `src/modules/inventory/services/inventory.service.ts` | class công khai của inventory | `actorUserId = null` như Ticket 30 | checkout (buyer cancel) |

## 2. Tests per AC

Test design: `.delivery/53-staff-cod-order-operations/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC08 | `src/security/contracts/role-permissions.spec.ts`: Quản lý shop có hai Quyền đơn, Admin có mọi Quyền<br>`test/admin/checkout/admin-orders.e2e-spec.ts`: TC-SORD-009 Khách hàng 403, không token 401, Quản lý shop và Admin 200 | — | — | — |
| AC01 | `src/modules/checkout/services/admin-orders.service.spec.ts`: chuyển query cho repo<br>`test/admin/checkout/admin-orders.e2e-spec.ts`: TC-SORD-001 lọc trạng thái, phương thức, khoảng ngày, `customerId`; tìm Mã đơn (chữ thường) và SĐT; cột đúng; 400 `limit` 101, `customerId` không UUID | — | — | — |
| AC02 | `src/modules/checkout/models/order-transitions.spec.ts`: `staffActionsFor` theo trạng thái × phương thức<br>`src/modules/checkout/services/admin-orders.service.spec.ts`: 404; tên người thực hiện; không `MANAGE` → `[]`<br>`test/admin/checkout/admin-orders.e2e-spec.ts`: TC-SORD-002 field đã chốt, bản chụp giá, lịch sử có tên, `allowedActions`; 404; 400 | — | — | — |
| AC04 | `test/admin/checkout/admin-orders.e2e-spec.ts`: TC-SORD-005 đếm đơn khác `RETURNED_TO_SENDER` cùng SĐT, không đếm chính nó hay SĐT khác; vẫn xác nhận được | — | — | — |
| AC03 | `src/modules/checkout/models/order-transitions.spec.ts`: T6, T8 STAFF COD; đơn online, cặp ngoài bảng → null<br>`src/modules/checkout/services/staff-order-transitions.service.spec.ts`: bulk gom kết quả từng đơn<br>`test/admin/checkout/admin-orders.e2e-spec.ts`: TC-SORD-003 đơn lẻ `PLACED`→`CONFIRMED`→`PACKING`, sai trạng thái 409; TC-SORD-004 bulk kết quả lẫn, id trùng hoặc 101 id → 400 | — | — | — |
| AC05 | `src/modules/inventory/services/inventory.service.spec.ts`: movement mang `actorUserId`<br>`test/admin/checkout/admin-orders.e2e-spec.ts`: TC-SORD-006 huỷ từ `PLACED`, `CONFIRMED`, `PACKING`: tồn về, 1 `CANCEL_RESTOCK` có người thực hiện, Voucher trả; thiếu lý do 400; `SHIPPING` và đơn online 409 | — | — | — |
| AC06 | `src/modules/checkout/services/staff-order-transitions.service.spec.ts`: ghi audit before/after và history STAFF<br>`test/admin/checkout/admin-orders.e2e-spec.ts`: TC-SORD-007 dòng `audit_logs` và `order_status_histories` mỗi thao tác | — | — | — |
| AC07 | `src/modules/checkout/services/staff-order-transitions.service.spec.ts`: `updateStatusIf` false → 409, không tác động kèm<br>`test/system/staff-order-transition-race.e2e-spec.ts`: TC-SORD-008 hai huỷ đồng thời, xác nhận cùng huỷ đồng thời: một thành công; tồn, Voucher, history một lần | — | — | — |

## 3. Test data (capability `real-api`)

Không dùng. Dữ liệu e2e: `test/support/catalog-fixtures.ts`, `cod-order-fixtures.ts`, `test-accounts.ts`, `voucher-fixtures.ts`; `RETURNED_TO_SENDER` và đơn `ONLINE` đặt thẳng bằng Prisma trong test.

## 4. Shared-environment writes (approved at G1)

Không có. Không migration.

## 5. External requests

Không có.

## 6. Test → evidence map

`.delivery/53-staff-cod-order-operations/evidence-map.json`: TC-SORD-001 → AC01, 002 → AC02, 003, 004 → AC03, 005 → AC04, 006 → AC05, 007 → AC06, 008 → AC07, 009 → AC08.
