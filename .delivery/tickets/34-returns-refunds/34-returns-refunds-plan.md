# 34-returns-refunds: Plan

Spec: [34-returns-refunds-spec.md](34-returns-refunds-spec.md). Mode: full.

Luật: prisma-conventions (ba bảng mới có `created_at`/`updated_at`, `@@map` số nhiều, tiền `BigInt`, FK có index, CHECK và partial UK viết tay; sửa 11-database); module-architecture §7 thêm cạnh `checkout → returns-refunds` và `returns-refunds → payment, inventory, auth`, §9 luật 5 (chỉ import `<m>.module.js`, `<m>.service.js`), `returns-refunds` đọc đơn qua Port `OrderDirectory` ghép ở `src/composition/`; strategy *Tên test*, Port có fake in-memory, e2e route ở `test/admin/returns-refunds/` và `test/admin/checkout/`, e2e có worker, đua, migration ở `test/system/`; mỗi dòng lỗi của bảng API một e2e; `checkout-worker.module.ts` đổi nên chạy thêm `outbox.e2e-spec.ts`, spec có worker; traceability BR-INV-08, BR-REF-01/03/05/06, BR-RET-01, 03..10, mục 4.4 có test PASS (BR-REF-02: phần Đổi trả).

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03 | schema, migration, module mới, tạo Đổi trả, sửa lý do | `return-policy.spec.ts`, `return-requests.service.spec.ts` | TC-RTN-001..005 | — |
| S2 | AC04, AC05, AC06, AC07, AC08, AC09, AC10, AC11 | nhận hàng, quyết định, Hoàn tiền, `payment`, `inventory` | `return-decision.service.spec.ts`, `refunds.service.spec.ts`, `returns-refunds.service.spec.ts`, `inventory.service.spec.ts`, `payment.service.spec.ts` | TC-RTN-006..017 | S1 |
| S3 | AC12, AC13 | guard T13, nhập lại đơn, tài liệu | `order-completion.service.spec.ts`, `order-restock.service.spec.ts` | TC-RTN-018..021 | S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | schema.prisma, enums.prisma, identity.prisma, 20270101150000_returns_refunds/migration.sql, returns-refunds.module.ts, return.model.ts, refund.model.ts, order-snapshot.model.ts, return-policy.ts, order-directory.port.ts, return.repository.ts, refund.repository.ts, prisma-return.repository.ts, prisma-refund.repository.ts, returns-refunds-prisma.ts, return-requests.service.ts, admin-order-returns.controller.ts, admin-returns.controller.ts, return-request.dto.ts, return-response.dto.ts, return-response.mapper.ts, order-directory.module.ts, checkout-orders.module.ts, checkout.service.ts, order-snapshot.repository.ts, prisma-order-snapshot.repository.ts, app.module.ts, worker.module.ts, permission.enum.ts, role-permissions.ts, role-permissions.spec.ts, business-errors.ts, api-tags.ts, openapi.json, oxlint.json (sinh lại), in-memory-returns-refunds.ts, cod-order-fixtures.ts, return-fixtures.ts, lock-wait.ts | tạo, liệt kê | — | 400, 401, 403, 404, 409 |
| AC02 | return-policy.ts, return-requests.service.ts | giảm trên 50% | — | 409 |
| AC03 | return-requests.service.ts | sửa lý do, audit | — | 404, 409 |
| AC04 | return-requests.service.ts, return-decision.service.ts | chuyển có điều kiện | — | 409 |
| AC05 | return-decision.service.ts, return-request.dto.ts | nhận, quyết định | — | 400, 409 |
| AC06 | inventory.service.ts, inventory.model.ts, prisma-inventory.repository.ts | `restockReturned`, `return_id` | — | — |
| AC07 | return-policy.ts, return-decision.service.ts | số hoàn lũy kế | — | — |
| AC08 | return-decision.service.ts, prisma-return.repository.ts | `hasOpen` | — | — |
| AC09 | returns-refunds.service.ts, refund-requests.service.ts, refunds.service.ts, admin-refunds.controller.ts, refund.dto.ts, refund-response.mapper.ts, payment.service.ts, payment.model.ts, payment.repository.ts, prisma-payment.repository.ts, cod-collection.repository.ts, prisma-cod-collection.repository.ts | yêu cầu, giới hạn, ghi nhận | — | 400, 404, 409 |
| AC10 | refunds.service.ts, refund.dto.ts, migration.sql, cod-collections-migration.e2e-spec.ts (FK mới) | COD | — | 400, 409 |
| AC11 | admin-returns.e2e-spec.ts | chỉ test | — | — |
| AC12 | order-completion.service.ts, checkout-worker.module.ts, order-transitions.ts | guard | — | — |
| AC13 | order-restock.service.ts, admin-order.repository.ts, prisma-admin-order.repository.ts, prisma-buyer-order.repository.ts, admin-order.model.ts, admin-orders.service.ts, admin-orders.service.spec.ts, admin-order-query.dto.ts, admin-order-response.dto.ts, admin-order-response.mapper.ts, admin-orders.controller.ts, checkout.module.ts, shipment-incident.service.ts (chú thích), tài liệu: refunds-returns.md, ordering.md, inventory.md, payments.md, 01-system.md, 03-api.md, 04-data-flows.md, 05-auth-security.md, 11-database.md, module-architecture-conventions.md, module-architecture.md, traceability.md, plan/README.md, 34-returns-refunds.md, 35-order-notifications.md | lọc, xác nhận nhập lại | — | 404, 409 |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| src/common/errors/business-errors.ts | `code` lỗi chỉ khai ở đây (ADR 0025) | chỉ thêm mã | `ErrorResponseDto`, OpenAPI |
| src/common/swagger/api-tags.ts | tag chỉ khai ở đây | chỉ thêm tag | `openapi.ts` |
| src/security/contracts/permission.enum.ts, role-permissions.ts | Quyền chỉ khai ở đây (ADR 0022) | chỉ thêm Quyền | guard, Auth |

## 2. Tests per AC

Test design: `.delivery/34-returns-refunds/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `return-policy.spec.ts`: biên 7 × 24 giờ; `return-requests.service.spec.ts`: số lượng còn lại<br>TC-RTN-001: tạo, `requested_at` của server, đúng mốc được, quá 1 giây 409; TC-RTN-002: 400, 401, 403, 404, chưa giao 409, hết số lượng 409 | — | — | — |
| AC02 | `return-policy.spec.ts`: 50% được, trên 50% không<br>TC-RTN-003: `changed_mind` 409, hai lý do kia được; thiếu hoặc lạ lý do 400 | — | — | — |
| AC03 | `return-requests.service.spec.ts`: trạng thái × dòng giảm sâu<br>TC-RTN-004: sửa khi `recorded`, `received`, audit cũ/mới, ai chịu phí; TC-RTN-005: 409 không đổi gì, 400, 401, 403, 404 | — | — | — |
| AC04 | `return-decision.service.spec.ts`: mọi cặp trạng thái<br>TC-RTN-006: đủ vòng đời, đơn vẫn `DELIVERED`; bỏ bước, đi ngược 409; lỗi 400, 401, 403, 404 | — | — | — |
| AC05 | `return-decision.service.spec.ts`: thiếu dòng, thừa dòng, vượt số gửi trả<br>TC-RTN-007: nhận hàng không đổi Tồn kho; quyết định sai 400 | — | — | — |
| AC06 | `inventory.service.spec.ts`: `restockReturned`<br>TC-RTN-008: một phần: chỉ phần chọn nhập lại vào kho, movement gắn đơn, Đổi trả, người; ghi chú gửi lại | — | — | — |
| AC07 | `return-policy.spec.ts`: 180.000đ; 99, 100, 100; property; `return-decision.service.spec.ts`<br>TC-RTN-009: từ chối hết: không Hoàn tiền; TC-RTN-010: trả từng lần, tổng bằng phần thực trả, không có Phí ship | — | — | — |
| AC08 | `return-decision.service.spec.ts`: hoàn 0đ<br>TC-RTN-011: hoàn 0đ vẫn nhập kho, không Hoàn tiền, không còn mở | — | — | — |
| AC09 | `refunds.service.spec.ts`, `returns-refunds.service.spec.ts`, `payment.service.spec.ts`<br>TC-RTN-012: ghi nhận online, danh sách lọc; TC-RTN-013: 400, 401, 403, 404, ghi lại 409; TC-RTN-014: hai quyết định, hai yêu cầu Hoàn tiền song song một lần, không vượt số nhận; TC-RTN-015: số tiền theo từng nguồn | — | — | — |
| AC10 | `refunds.service.spec.ts`: trường theo nguồn tiền<br>TC-RTN-016: COD: thiếu, sai 4 số, số tài khoản đầy đủ 400; ghi nhận; vượt khoản thu 409; đơn COD huỷ không Hoàn tiền; TC-RTN-017: CHECK, UK, không có cột số tài khoản | — | — | — |
| AC11 | TC-RTN-018: Đổi trả `wrong_item` xong, không đơn mới, không có route đổi | — | — | — |
| AC12 | `order-completion.service.spec.ts`: còn mở thì giữ<br>TC-RTN-019: giữ ở `recorded`, `received`, `accepted` còn nợ; xong thì `COMPLETED` | — | — | — |
| AC13 | `order-restock.service.spec.ts`: bảng trạng thái × `goods_at_cancel`<br>TC-RTN-020: danh sách gồm T12, T14 chưa rời Kho; không gồm mất/hư, huỷ trước Bàn giao; xác nhận cộng tồn; TC-RTN-021: song song và gọi lại một lần, 400, 401, 403, 404, 409 | — | — | — |

## 3. Test data (capability `real-api`)

Tắt. Fixture có sẵn, `payments` seed bằng Prisma.

## 6. Test → evidence map

`evidence-map.json`: TC-RTN-001..021 → AC theo bảng 2.
