# 33-staff-order-operations: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [33](../../../docs/supporting/plan/tasks/done/33-staff-order-operations.md) — Nghiệp vụ Staff xử lý đơn |
| Code | `feature/33-staff-order-operations` — commits: `git log --oneline --grep "(33)"` |
| Date | 2027-01-01 |
| Mode | full (slices S1…S3) |
| Results | unit 1562/1562 · tooling 437/437 · e2e 790/790 (1 skip có sẵn) · real API 0/0 (không chạy) |

## 1. Summary

AC01–AC08 đạt với GHN giả. Quản lý shop lọc và gỡ Cờ, huỷ đơn COD đang giao khi Vận đơn gặp sự cố (T14), sửa thông tin giao hàng trước khi có Vận đơn. Worker chuyển đơn Đã giao đủ 7 × 24 giờ sang Hoàn tất (T13). Vế "không còn Đổi trả mở" của AC04 hiện luôn đúng vì chưa có cách tạo Đổi trả; guard đi cùng bảng `returns` ở Ticket 34.

## 2. Results per AC

`OPS` = `test/admin/checkout/admin-order-operations.e2e-spec.ts`, `SYS` = `test/system/staff-order-operations.e2e-spec.ts`.

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Lọc theo loại Cờ, gỡ Cờ | OPS:75 TC-SOPS-001, OPS:93 TC-SOPS-002, OPS:104 TC-SOPS-003 | đơn COD, Cờ từng loại | ✅ | `.delivery/evidence/33-staff-order-operations/e2e/AC01/` |
| AC02 | Audit mọi thao tác mới | OPS:281 TC-SOPS-005 | một đơn qua ba thao tác | ✅ | `.delivery/evidence/33-staff-order-operations/e2e/AC02/` |
| AC03 | T14, hàng chưa rời kho hay mất/hư, huỷ Khoản thu COD | OPS:124 TC-SOPS-006, OPS:147 TC-SOPS-007, SYS:95 TC-SOPS-008, SYS:109 TC-SOPS-018, SYS:124 TC-SOPS-017, `staff-order-transition-race.e2e-spec.ts:104` TC-SOPS-009 | GHN giả báo sự cố, từ chối huỷ, báo đã giao | ✅ | `.delivery/evidence/33-staff-order-operations/e2e/AC03/` |
| AC04 | Hoàn tất sau 7 ngày, ghi thời điểm chốt | SYS:149 TC-SOPS-010, SYS:169 TC-SOPS-011 | thiếu 1 ms, đủ, quá 1 ms | ✅ (guard Đổi trả: Ticket 34) | `.delivery/evidence/33-staff-order-operations/e2e/AC04/` |
| AC05 | Đếm Hoàn hàng bằng partial index | `staff-order-operations-migration.e2e-spec.ts:23` TC-SOPS-004, `admin-orders.e2e-spec.ts:159` TC-SORD-005 | `EXPLAIN` trên DB test | ✅ | `.delivery/evidence/33-staff-order-operations/e2e/AC05/` |
| AC06 | Sửa thông tin giao hàng | OPS:179 TC-SOPS-012, OPS:203 TC-SOPS-013, OPS:228 TC-SOPS-014 | ba trạng thái; Vận đơn lỗi, đang tạo | ✅ | `.delivery/evidence/33-staff-order-operations/e2e/AC06/` |
| AC07 | Lượt Voucher theo số lúc đặt | OPS:241 TC-SOPS-015 | Voucher một lượt mỗi người | ✅ | `.delivery/evidence/33-staff-order-operations/e2e/AC07/` |
| AC08 | Audit mỗi lần sửa | OPS:266 TC-SOPS-016 | hai lần sửa, một lần gửi lại | ✅ | `.delivery/evidence/33-staff-order-operations/e2e/AC08/` |

Evidence index: `.delivery/evidence/33-staff-order-operations/INDEX.md`. Look first: `src/modules/checkout/services/staff-order-transitions.service.ts`, `shipment-incident.service.ts`.

### Verification

Gate `verify`: GATE GREEN, `.delivery/33-staff-order-operations/verification.json`. Ngoài gate, qua `full-check`: `npm test`, `npm run test:scripts`, `npm run typecheck` xanh; `npm run test:e2e` (toàn bộ) 790/790, 1 skip có sẵn.

- Code viết trước test ở từng slice; bù bằng cách gỡ từng guard và thấy test đỏ: Cờ sự cố, `goods` thừa, 7 ngày, Vận đơn đang xử lý, Cờ của đơn khác, huỷ lặp ở GHN.
- Real API: không chạy, sandbox GHN cần token của chủ dự án.

## 3. External requests

Không có.

## 4. Code review

How it ran (`check-report` needs every row; one line each):

| | |
| --- | --- |
| Base | `HEAD` 45be5110 (chưa commit code của ticket) |
| Diffs | `review-standards.diff` 2865 dòng; `review-spec.diff` 1503 dòng |
| Mode | parallel: hai worker mới, chỉ đọc; phần sửa sau vòng 1 do phiên chính kiểm lại |
| Standards sources | `CONTRIBUTING.md`, `docs/canonical/conventions/`, `docs/canonical/testing/strategy.md`, `.claude/rules/`, `docs/agents/code-review.md` |
| Spec inputs | spec, plan, ticket, business/03–05, traceability; `userRequested` rỗng |
| Mechanical checks | check-state, check-test-design, check-ac-trace, check-scope OK; cap:boundaries GREEN |
| Rounds | 1: S1, S2, P1, P2, P4; gate `verify` chạy sau vòng này GREEN |

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | low | `11-database.md` §4.1, §4.6 | `goods_at_cancel` ghi nhầm vào bảng `users` | prisma-conventions: 11-database là nguồn sự thật | fixed |
| S2 | low | `payment.service.ts:38` | chú thích nói T12, T14 chưa gọi | tài liệu trái code | fixed |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `shipment-incident.service.ts:30` | T14 thắng cả khi GHN đã báo giao nhưng worker chưa áp dụng: huỷ nhầm Khoản thu COD | AC03 | fixed: 409, TC-SOPS-017 |
| P2 | missing | `shipment-cancellation.service.ts:37` | GHN không cho huỷ thì chỉ có log | AC03 | fixed: Cờ `ghn_cancel_refused`, TC-SOPS-018 |
| P3 | missing | `order-completion.service.ts:45` | guard Đổi trả chưa có | AC04 | reported: Ticket 34 nhận guard, ghi rõ ở ticket |
| P4 | possibly wrong | `prisma-admin-order.repository.ts:89` | Prisma ép kiểu tham số nên partial index không được dùng (`EXPLAIN` xác nhận) | AC05 | fixed: hằng trong SQL |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | OPS:75, OPS:93, OPS:104 | yes | HTTP và dòng Cờ trong DB |
| AC02 | OPS:281 | yes | người, trước, sau |
| AC03 | OPS:124, OPS:147, SYS:95, SYS:109, SYS:124 | yes với GHN giả | tồn kho và lượt Voucher không đổi |
| AC04 | SYS:149, SYS:169 | yes cho phần thời gian | Đổi trả: Ticket 34 |
| AC05 | `staff-order-operations-migration.e2e-spec.ts:38`, `admin-orders.e2e-spec.ts:159` | yes | `EXPLAIN` chạy trên bản chép câu SQL |
| AC06 | OPS:179, OPS:203, OPS:228, `shipment-handover-race.e2e-spec.ts:66` | yes | so cả dòng đơn trước và sau |
| AC07 | OPS:241 | yes | số A bị từ chối, số B đặt được |
| AC08 | OPS:266 | yes | gửi lại không thêm dòng |

### 4.4 Scope

`check-scope`: SCOPE OK. File dùng chung: `business-errors.ts` (thêm hai mã `contact_not_editable`, `flag_already_resolved`). Ba fake Cờ trùng nhau gộp thành `in-memory-order-flag.repository.ts`. Đổi nhỏ của Ticket 128: GHN báo `cancel` cho đơn đã huỷ không gắn Cờ mới.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

### 4.6 Review gaps

Không có gap nào.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Guard "không còn Đổi trả mở" của T13 phải vào cùng PR với route tạo Đổi trả | medium | Ticket 34 |
| 2 | Chưa gọi GHN thật: câu trả lời khi huỷ Vận đơn đang sự cố là theo adapter của Ticket 32 | medium | nghiệm thu sandbox |
| 3 | Migration tạo hai index trên `orders` không `CONCURRENTLY`: khoá ghi trong lúc tạo | low | người deploy |
| 4 | Không kiểm được PR khác của Ticket 33: `gh pr list` không dùng được ở môi trường này | low | chủ repo |
| 5 | Staff xác nhận, đóng gói đơn online vẫn 409 (ngoài AC) | low | Ticket 29 |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| Không có (chỉ DB test của worktree) | 2027-01-01 | — | — |

## 7. Re-run

```bash
npx vitest run --project app src/modules/checkout src/modules/fulfillment
npx vitest run --config ./vitest.config.e2e.ts test/admin/checkout test/system/staff-order
```
