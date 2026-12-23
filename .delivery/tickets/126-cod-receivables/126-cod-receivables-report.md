# 126-cod-receivables: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [126-cod-receivables](../../../docs/supporting/plan/tasks/done/126-cod-receivables.md) — Ghi Khoản thu COD khi đặt đơn và huỷ khi huỷ đơn |
| Code | `feature/126-cod-receivables` — commits: `git log --oneline --grep "(126)"` |
| Date | 2026-12-23 |
| Mode | full (slices S1–S2) |
| Results | unit 1085/1085 · e2e 107/107 (16 file của ticket); `npm run test:e2e` đủ bộ trước review 690/691, 1 skip sẵn có · real API — |

## 1. Summary

AC01–AC09 đạt, không AC nào bị chặn. Migration `20261223110000_cod_collections` tạo bảng `cod_collections` (UK `order_id`, CHECK số tiền và `collected_at`) và tạo khoản thu cho đơn COD đã có. `PaymentService` có `createCodReceivable`, `cancelCodReceivable`, `markCodCollected`; đặt đơn COD (T2) tạo khoản thu `PENDING` bằng Tổng tiền đơn trong cùng giao dịch; huỷ của Khách hàng (T7) và Staff (T7, T9) huỷ khoản thu đúng một lần, kể cả khi đồng thời. `markCodCollected` chưa có caller (T11, Ticket 32). Không đổi API.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Bảng, UK, CHECK, FK RESTRICT | `cod-receivable.e2e-spec.ts`, TC-COD-001 | nestjs_demo_test | ✅ | `evidence/126-cod-receivables/e2e/AC01/` |
| AC02 | T2 tạo khoản thu `PENDING` = Tổng tiền đơn | `checkout.e2e-spec.ts`, `checkout.spec.ts`, TC-COD-002 | nestjs_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | T7, T9 huỷ khoản thu một lần; thiếu khoản thu → 500 | `buyer-orders`, `admin-orders`, `cod-receivable-race`, `cod-receivable-rollback` e2e, TC-COD-003…006, 011 | nestjs_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | `markCodCollected`, lặp `false`, 409 | `cod-receivable.e2e-spec.ts`, `payment.service.spec.ts`, TC-COD-007 | nestjs_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | Migration tạo khoản thu cho đơn COD đã có | `cod-collections-migration.e2e-spec.ts`, TC-COD-008 | nestjs_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | Chỉ `checkout → payment` qua class công khai | `step:cap:boundaries` | — | ✅ | `…/logs/` |
| AC07 | Lỗi sau khi ghi khoản thu → rollback | `cod-receivable`, `cod-receivable-rollback` e2e, TC-COD-009, 010 | nestjs_demo_test | ✅ | `…/e2e/AC07/` |
| AC08 | Tài liệu canonical, GLOSSARY khớp code | `step:script:conventions` | — | ✅ | `…/logs/` |
| AC09 | Không đổi API | `step:script:swagger` | — | ✅ | `…/logs/` |

Evidence index: `evidence/126-cod-receivables/INDEX.md`. Look first: `e2e/AC03/` (huỷ đồng thời, huỷ thiếu khoản thu) và `e2e/AC07/` (đặt đơn lỗi sau khi ghi khoản thu).

### Verification

Gate `.delivery/126-cod-receivables/logs/gate/verify/summary.md`, `verification.json`: 13 bước GREEN (lint, typecheck, tests, e2e 16 file, `cap:boundaries`, `script:*` gồm `migrate-drift`, scope, ac-trace). Không bỏ qua bước nào, không ngoại lệ. DB test dùng chung với worktree 125 (Q13): mỗi lệnh qua khoá, khoá reset rồi seed như CI.

Rebase onto dev f6dacc9f, verify lại xanh; review main: rebase không đổi code, src/test/prisma giữ nguyên.

Assertion chính: AC01 `test/system/cod-receivable.e2e-spec.ts:61`; AC03 `test/system/cod-receivable-race.e2e-spec.ts:77` (`[200, 409]`), `:92` (`[false, true]`), `test/system/cod-receivable-rollback.e2e-spec.ts` TC-COD-011 (500, đơn `PLACED`, tồn và Voucher giữ nguyên); AC05 `test/system/cod-collections-migration.e2e-spec.ts:54`; AC07 TC-COD-010 (500, không đơn, không khoản thu, tồn giữ nguyên).

DB dev `nestjs_demo` (approvedMutations): trước khi áp chỉ còn `20261223110000_cod_collections` chưa áp; kiểm kê trước 0 đơn, chưa có bảng; `prisma migrate deploy` áp đúng migration này; sau: 0 khoản thu, 0 lệch, schema up to date. Không seed, không reset.

## 3. External requests

Không có.

## 4. Code review

Mode `parallel`: hai worker chỉ đọc (Standards, Spec), base `HEAD`; báo cáo `logs/review-standards.md`, `logs/review-spec.md`. Hai vòng: r1 sửa cả batch (round check đỏ vì spec mới chưa xoá Tính thử khi dọn, report vượt cap); r2 sửa hai chỗ đó, `logs/gate/review-r2/` GREEN.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | Minor | `docs/canonical/conventions/module-architecture-conventions.md:123` | Chiều gọi §7 thiếu `checkout → payment` | module-architecture §7 | fixed |
| S2 | Minor | `test/system/cod-receivable.e2e-spec.ts:109` | Tên test `control:` thiếu mã luật | strategy.md | fixed: `T2 AC07: control — …` |
| S3 | Nit | `src/modules/checkout/services/buyer-orders.service.spec.ts:149` | "after the status change" không kiểm thứ tự | code-quality §11 | fixed: assert đơn đã `CANCELLED` lúc gọi |
| S4 | Nit | `src/modules/checkout/services/staff-order-transitions.service.spec.ts:67` | Fake chỉ trả `true` lần đầu | code-review §4.H | fixed |
| S5 | Nit | `src/modules/payment/services/payment.service.ts:58` | `throw new Error` khi thiếu khoản thu | module-architecture §5 | reported: cố ý 500 + rollback (Q7), TC-COD-011 kiểm |
| S6 | Minor | `src/modules/payment/data/prisma/payment-prisma.ts:12` | `SameValues` khai báo lại | Duplicated Code | fixed: dùng tuple `enumsMatchPrisma` |
| S7 | Nit | `src/modules/payment/services/contracts/cod-collection.repository.ts:11` | `to` + `collectedAt` đi cặp | Data Clumps | reported: một caller, CHECK DB chặn cặp sai |
| S8 | Nit | `test/system/cod-receivable-race.e2e-spec.ts:48` | `together()` bản sao thứ 4 | Duplicated Code | reported: gom helper ngoài ticket |
| S9 | Nit | 10 chuỗi dọn đơn e2e | thêm `codCollection.deleteMany` | Shotgun Surgery | reported: FK RESTRICT bắt buộc; gom ngoài ticket |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `test/system/cod-receivable.e2e-spec.ts:96` | AC07 không qua đường đặt đơn | AC07 | fixed: TC-COD-010 |
| P2 | missing | `src/modules/checkout/services/buyer-orders.service.ts:59` | Chưa test huỷ thiếu khoản thu | AC03, Q7 | fixed: TC-COD-011 (Khách hàng); Staff dùng cùng `TransactionRunner` và hàm |
| P3 | possibly wrong | `test/system/cod-receivable-race.e2e-spec.ts:62` | Barrier không ép chồng giao dịch | AC03 | reported: đúng strategy.md "Test đồng thời" |
| P4 | possibly wrong | spec §3 dòng 35 | `POST /admin/orders/cancel` không tồn tại | AC03 | fixed |
| P5 | possibly wrong | `prisma/migrations/20261223110000_cod_collections/migration.sql:51` | Khối `DO` đếm bằng điều kiện INSERT | AC05 | reported: đã áp DB dev, không sửa; TC-COD-008 là bằng chứng |
| P6 | missing | unit checkout, buyer, staff spec | Unit chỉ kiểm mock | AC02, AC03 | reported: e2e TC-COD-002…004 kiểm DB |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-COD-001 | yes | |
| AC02 | TC-COD-002 | yes | replay không thêm dòng |
| AC03 | TC-COD-003…006, 011 | yes | |
| AC04 | TC-COD-007 | yes | |
| AC05 | TC-COD-008 | yes | |
| AC06 | `cap:boundaries` | yes | tĩnh |
| AC07 | TC-COD-009, 010 | yes | |
| AC08 | `script:conventions` | yes | |
| AC09 | `script:swagger` | yes | |

### 4.4 Scope

`check-scope` OK. File dùng chung đã đổi: `checkout.module.ts`, `cod-order-fixtures.ts` và 8 spec e2e (dọn `cod_collections`), `module-architecture-conventions.md` (r1); spec liên quan chạy trong round check.

### 4.5 Requested changes

Không có.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| R1 | Rebase với 125: cùng sửa `schema.prisma`, `enums.prisma`, dòng "Chưa có bảng" ở `11-database.md` §7 | Low | main session |
| R2 | `markCodCollected` chưa có caller; T11, T12, T14 ở Ticket 32, 33 | Low | Ticket 32, 33 |
| R3 | Link Ticket 126 ở `11-database.md`, `payments.md`, `ordering.md` trỏ `tasks/todo/` | Low | main session (ship) |
| R4 | Đã giải quyết: 2 test `seed-admin-concurrency` đỏ do khoá reset không seed; khoá nay seed như CI | — | — |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| DB dev `nestjs_demo`: migration `20261223110000_cod_collections` | 2026-12-23 | `prisma migrate deploy` (approvedMutations) | đã áp; `cod_collections` rỗng |

## 7. Re-run

```bash
npx vitest run src/modules/payment src/modules/checkout/services
npx vitest run --config ./vitest.config.e2e.ts test/system/cod-receivable.e2e-spec.ts test/system/cod-receivable-rollback.e2e-spec.ts test/system/cod-collections-migration.e2e-spec.ts test/system/cod-receivable-race.e2e-spec.ts test/storefront/checkout/checkout.e2e-spec.ts test/storefront/checkout/buyer-orders.e2e-spec.ts test/admin/checkout/admin-orders.e2e-spec.ts
"<dt>" slice-gate --key 126-cod-receivables --label verify --trace --specs <16 spec e2e của ticket>
```
