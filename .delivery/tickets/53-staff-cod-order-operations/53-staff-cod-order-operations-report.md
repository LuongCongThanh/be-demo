# 53-staff-cod-order-operations: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [53-staff-cod-order-operations](../../../docs/supporting/plan/tasks/todo/53-staff-cod-order-operations.md) — Staff xử lý đơn COD cơ bản |
| Code | `feature/53-staff-cod-order-operations` — commits: `git log --oneline --grep "(53)"` |
| Date | 2026-12-22 |
| Mode | full (slices S1–S2) |
| Results | unit 902/902 · e2e 584/586 (2 skipped sẵn có) · real API — |

## 1. Summary

AC01–AC08 đạt, không AC nào bị chặn. Back-office có `GET /admin/orders` (lọc trạng thái, phương thức thanh toán, khoảng ngày, Mã đơn hoặc SĐT, Khách hàng) và `GET /admin/orders/:id` (lịch sử trạng thái có họ tên người thực hiện, `allowedActions`, `previousReturnedToSenderCount` cho đơn COD). Staff và Admin xác nhận (T6), đưa vào Đang đóng gói (T8), huỷ có lý do (T7, T9) từng đơn, và xác nhận hoặc đóng gói hàng loạt với kết quả riêng từng đơn. Huỷ trả Hàng chờ xuất (movement `CANCEL_RESTOCK` mang id Staff) và lượt Voucher đúng một lần, kể cả khi nhiều request đồng thời. Mỗi chuyển ghi lịch sử trạng thái và audit. Hai Quyền mới `OPERATIONS_ORDER_VIEW`, `OPERATIONS_ORDER_MANAGE` (Staff, Admin). Không có migration và không có Breaking Change.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Danh sách đơn, bộ lọc, 400 | `admin-orders.e2e-spec.ts`, `admin-orders.service.spec.ts`, TC-SORD-001 | be_demo_test | ✅ | `evidence/<KEY>/e2e/AC01/` |
| AC02 | Chi tiết đơn, lịch sử, `allowedActions`, 404/400 | `admin-orders.e2e-spec.ts`, `admin-orders.service.spec.ts`, `order-transitions.spec.ts`, TC-SORD-002 | be_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | T6, T8 đơn lẻ và hàng loạt, 409 `invalid_transition` | `admin-orders.e2e-spec.ts`, `staff-order-transitions.service.spec.ts`, `order-transitions.spec.ts`, TC-SORD-003, 004 | be_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | `previousReturnedToSenderCount` (BR-ORD-11) | `admin-orders.e2e-spec.ts`, `admin-orders.service.spec.ts`, TC-SORD-005 | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | Huỷ T7, T9 có lý do; trả tồn, Voucher; cả đơn (BR-ORD-05) | `admin-orders.e2e-spec.ts`, `staff-order-transitions.service.spec.ts`, `inventory.service.spec.ts`, TC-SORD-006 | be_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | Lịch sử trạng thái và audit mỗi chuyển | `admin-orders.e2e-spec.ts`, `staff-order-transitions.service.spec.ts`, TC-SORD-007 | be_demo_test | ✅ | `…/e2e/AC06/` |
| AC07 | Đồng thời: tác động kèm đúng một lần | `staff-order-transition-race.e2e-spec.ts`, `staff-order-transitions.service.spec.ts`, TC-SORD-008 | be_demo_test | ✅ | `…/e2e/AC07/` |
| AC08 | Quyền, 401/403 | `role-permissions.spec.ts`, `admin-orders.e2e-spec.ts`, TC-SORD-009 | be_demo_test | ✅ | `…/e2e/AC08/` |

Evidence index: `evidence/<KEY>/INDEX.md`. Look first: `e2e/AC07/` (race huỷ và xác nhận) và `e2e/AC03/` (kết quả từng đơn của route hàng loạt).

### Verification

Gate: `.delivery/<KEY>/logs/gate/verify/summary.md`, `verification.json`. `npm test` 103 file (902 test), `npm run test:e2e` 62 file đạt, 1 file skip sẵn có. `script:e2e-contract-report` chạy vì controller và DTO đổi; `script:tooling-tests` không chạy vì `scripts/` và `.husky/` không đổi.

Assertion chính: AC03 `test/admin/checkout/admin-orders.e2e-spec.ts` (bulk `results` theo thứ tự request, 404/409 riêng từng đơn); AC05 cùng file (`inventory.quantity` về 10, một `CANCEL_RESTOCK` có `actorUserId` Staff, `usedCount` 0); AC07 `test/system/staff-order-transition-race.e2e-spec.ts` (`[200, 409, 409, 409]`, đúng một movement, một dòng lịch sử `CANCELLED`, một audit).

DB test cục bộ lệch trước khi chạy: còn migration nháp `20261222100000_order_cancellation` của một commit cũ Ticket 30, nên `20261221140000` không áp được. Theo đồng ý của user: chỉ trên DB `*_test`, bỏ hai cột và enum của bản nháp, xoá hai dòng `_prisma_migrations`, chạy lại `prisma migrate deploy`. CI dùng DB mới nên không gặp.

## 3. External requests

Không có.

## 4. Code review

Mode `main`: hai lượt Standards rồi Spec trong session chính, cùng ngữ cảnh (không có worker riêng). Base `HEAD` (83e159bb), diff `logs/review-standards.diff`, `logs/review-spec.diff`; tiêu chí theo `docs/agents/code-review.md`.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | Low | `src/modules/checkout/data/prisma-admin-order.repository.ts:41` | Danh sách sắp `createdAt desc, id desc` (`NEWEST_FIRST`, có index) còn bộ lọc dùng `placedAt`; hai cột cùng `now()` khi đặt đơn | api-conventions: orderBy có tie-breaker | reported (giống buyer orders Ticket 30) |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `src/modules/checkout/services/staff-order-transitions.service.ts:60` | Route hàng loạt bắt mọi `BusinessError` thành lỗi từng đơn, nhưng mapper chỉ ra 404/409: lỗi loại khác sẽ báo sai status | AC03, Q13: lỗi riêng từng đơn 404/409 | fixed: chỉ bắt `NotFoundError`, `ConflictError`; test `staff-order-transitions.service.spec.ts` "an error other than…" |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `admin-orders.e2e-spec.ts` TC-SORD-001: `meta`, thứ tự id, cột, `q`, `customerId`, `from`/`to`, 400 | Yes | |
| AC02 | TC-SORD-002: `statusHistory` với `actorName`, `allowedActions`, 404/400; `order-transitions.spec.ts` `staffActionsFor` | Yes | |
| AC03 | TC-SORD-003/004: status sau T6/T8, 409 `invalid_transition`, lịch sử không thêm dòng; `results` bulk theo thứ tự, 400 | Yes | |
| AC04 | TC-SORD-005: đếm 2 đơn khác, đơn online `null` | Yes | |
| AC05 | TC-SORD-006: `quantity` về, một `CANCEL_RESTOCK` có `actorUserId` Staff, `usedCount` 0, cả hai dòng đơn; 400 lý do; 409 `SHIPPING`, online | Yes | |
| AC06 | TC-SORD-007: ba dòng audit và lịch sử với actor, before, after, reason | Yes | |
| AC07 | `staff-order-transition-race.e2e-spec.ts` TC-SORD-008: `[200,409,409,409]`, tác động kèm đúng một lần | Yes | barrier như Ticket 30 |
| AC08 | `role-permissions.spec.ts`, TC-SORD-009: 401, 403, 200 | Yes | |

### 4.4 Scope

`check-scope`: SCOPE OK (planned 29, requested 0, shared 0). File dùng chung đổi tương thích: `inventory.service.ts` (tham số tuỳ chọn `actorUserId`, buyer cancel giữ `null`, e2e Ticket 30 xanh), `prisma-buyer-order.repository.ts` (export select/map), `permission.enum.ts`, `role-permissions.ts`, `api-tags.ts`.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Chuyển của Staff trên đơn online (T6/T7 sau thanh toán), bàn giao, Cờ, T14: Ticket 29, 33 | Info | Ticket 29, 33 |
| 2 | Chưa có outbox/email báo Khách hàng khi Staff huỷ: Ticket 35 | Info | Ticket 35 |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | — | Không ghi môi trường dùng chung; e2e dọn dữ liệu của mình trên be_demo_test | — |

## 7. Re-run

```bash
npx vitest run src/modules/checkout src/modules/inventory/services src/security/contracts
npx vitest run --config ./vitest.config.e2e.ts test/admin/checkout/admin-orders.e2e-spec.ts test/system/staff-order-transition-race.e2e-spec.ts
```
