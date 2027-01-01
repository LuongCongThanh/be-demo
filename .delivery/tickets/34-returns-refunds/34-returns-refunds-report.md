# 34-returns-refunds: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [34](../../../docs/supporting/plan/tasks/done/34-returns-refunds.md) — Hoàn hàng, Đổi trả và Hoàn tiền |
| Code | `feature/34-returns-refunds` — commits: `git log --oneline --grep "(34)"` |
| Date | 2027-01-01 |
| Mode | full (slices S1…S3) |
| Results | unit 1644/1644 · tooling 437/437 · e2e 825/825 (1 skip có sẵn) · real API 0/0 (không có) |

## 1. Summary

AC01–AC13 đạt. Quản lý shop ghi nhận Đổi trả trong 7 × 24 giờ, xác nhận hàng về Kho, quyết định từng dòng và ghi nhận Hoàn tiền làm tay. Tiền hoàn tính lũy kế, không vượt số đã nhận; gọi lặp hay song song chỉ nhập kho và hoàn một lần. Đơn còn Đổi trả mở không sang Hoàn tất. Đơn Hoàn hàng và T14 chưa rời Kho có danh sách chờ và route nhập lại. Nhánh online kiểm bằng `payments` seed, vì luồng đặt đơn online thuộc Ticket 29.

## 2. Results per AC

`R` = `test/admin/returns-refunds/admin-returns.e2e-spec.ts`, `F` = `test/admin/returns-refunds/admin-refunds.e2e-spec.ts`, `S` = `test/system/returns-refunds.e2e-spec.ts`, `M` = `test/system/returns-refunds-migration.e2e-spec.ts`, `K` = `test/admin/checkout/admin-order-restock.e2e-spec.ts`.

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Đổi trả trong 7×24 giờ, giờ của server | R:64 TC-RTN-001, R:82 TC-RTN-002 | đúng mốc, quá 1 giây; gửi `requestedAt` 400 | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC01/` |
| AC02 | Lý do và chặn giảm trên 50% | R:117 TC-RTN-003 | 99.999/200.000 và đúng 50% | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC02/` |
| AC03 | Sửa lý do, audit | R:135 TC-RTN-004, R:152 TC-RTN-005 | `recorded`, `received`, đã quyết định | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC03/` |
| AC04 | Vòng đời, đơn không đổi | R:171 TC-RTN-006 | bỏ bước, đi ngược 409 | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC04/` |
| AC05 | Nhận hàng, quyết định theo dòng | R:198 TC-RTN-007 | sáu quyết định sai 400 | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC05/` |
| AC06 | Chỉ nhập kho phần được chọn | R:224 TC-RTN-008 | trả 3, nhận 2 | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC06/` |
| AC07 | Từ chối; hoàn lũy kế | R:248 TC-RTN-009, R:260 TC-RTN-010 | 99, 100, 100; 180.000đ | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC07/` |
| AC08 | Hoàn 0đ | R:275 TC-RTN-011 | dòng 1đ, Voucher 1đ | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC08/` |
| AC09 | Ghi nhận Hoàn tiền, giới hạn, trùng | F:51 TC-RTN-012, F:74 TC-RTN-013, S:90 TC-RTN-014, F:105 TC-RTN-015 | `payments` seed; gọi song song | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC09/` |
| AC10 | Hoàn tiền COD | F:131 TC-RTN-016, M:63 TC-RTN-017 | đúng 4 số; vượt khoản thu | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC10/` |
| AC11 | Không có đơn thay thế | R:283 TC-RTN-018 | `wrong_item` | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC11/` |
| AC12 | Giữ đơn khi Đổi trả mở | S:62 TC-RTN-019 | quá 14 ngày; đua với job | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC12/` |
| AC13 | Nhập lại Kho T12, T14 | K:56 TC-RTN-020, K:87 TC-RTN-021 | song song ba lệnh; GHN không cho huỷ | ✅ | `.delivery/evidence/34-returns-refunds/e2e/AC13/` |

Evidence index: `.delivery/evidence/34-returns-refunds/INDEX.md`. Look first: `src/modules/returns-refunds/services/return-decision.service.ts`, `refund-requests.service.ts`, migration `20270101150000_returns_refunds`.

### Verification

Gate `verify`: GATE GREEN, `.delivery/34-returns-refunds/verification.json`. Ngoài gate, qua `full-check`: `npm test`, `test:scripts`, `typecheck`, `lint`, `test:e2e` (toàn bộ) xanh.

- Code viết trước test. Bù lại: gỡ từng guard (19 chỗ, unit) và từng khoá (đơn, nguồn tiền, Đổi trả, thứ tự khoá; e2e), test đều đỏ.

## 3. External requests

Không có.

## 4. Code review

How it ran (`check-report` needs every row; one line each):

| | |
| --- | --- |
| Base | `HEAD` 2d992159 (chưa commit code của ticket) |
| Diffs | `review-standards.diff` 7453 dòng; `review-spec.diff` 3277 dòng |
| Mode | parallel: hai worker mới, chỉ đọc (lượt đầu dừng vì hết hạn mức, chạy lại từ đầu); phần sửa do phiên chính kiểm lại |
| Standards sources | `CONTRIBUTING.md`, `docs/canonical/conventions/`, `docs/canonical/testing/strategy.md`, `.claude/rules/`, `docs/agents/code-review.md` |
| Spec inputs | spec, plan, ticket, business/03–05, traceability; `userRequested` rỗng |
| Mechanical checks | check-state, check-test-design, check-ac-trace, check-scope OK; cap:boundaries GREEN |
| Rounds | 1: S1–S7, P1–P3; gate `verify` chạy lại sau vòng này GREEN |

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | medium | `11-database.md` §7 | vẫn ghi chưa có bảng `refunds`, `returns` | tài liệu khớp code | fixed |
| S2, S3 | low | `refunds-returns.md`, `payments.md` | tên hàm cũ; sơ đồ sai module gọi | tài liệu khớp code | fixed |
| S4 | low | `test/system/returns-refunds.e2e-spec.ts` | chờ cứng 300 ms | strategy.md: không `sleep` | fixed: chờ theo khoá thật |
| S5 | low | `checkout-orders.module.ts` | export cả Port có quyền ghi | module-architecture §7 | fixed |
| S6 | low | `return-response.mapper.ts` | mapper chứa nghiệp vụ | module-architecture §3 | fixed |
| S7 | medium | `returns-refunds.service.ts` | khoá nguồn tiền trước đơn: deadlock, tái hiện được (`40P01`) | module-architecture §6 | fixed, có test |
| S8 | low | `prisma-return.repository.ts` | một `UPDATE` mỗi dòng khi quyết định | prisma-conventions §4.4 | reported: giá trị khác nhau từng dòng, đơn ít dòng |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `order-restock.service.ts` | nhập lại được hàng khi GHN không cho huỷ Vận đơn | AC13 | fixed: 409 `shipment_exception_open` (Q16) |
| P2 | possibly wrong | `order-completion.service.ts` | 500 đơn bị giữ chặn mọi đơn khác | AC12 | fixed: lô sau bỏ đơn bị giữ |
| P3 | missing | `return-requests.service.ts` | chưa test đua giữa ghi nhận và T13 | AC12 | fixed |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | R:64, R:82 | yes | qua HTTP và DB |
| AC02 | R:117 | yes | qua HTTP và DB |
| AC03 | R:135, R:152 | yes | qua HTTP và DB |
| AC04 | R:171 | yes | qua HTTP và DB |
| AC05 | R:198 | yes | qua HTTP và DB |
| AC06 | R:224 | yes | qua HTTP và DB |
| AC07 | R:248, R:260 | yes | qua HTTP và DB |
| AC08 | R:275 | yes | qua HTTP và DB |
| AC09 | F:51, F:74, S:90, F:105 | yes | qua HTTP và DB |
| AC10 | F:131, M:63 | yes | qua HTTP và DB |
| AC11 | R:283 | yes | qua HTTP và DB |
| AC12 | S:62 | yes | qua HTTP và DB |
| AC13 | K:56, K:87 | yes | qua HTTP và DB |

### 4.4 Scope

`check-scope`: SCOPE OK. File dùng chung chỉ thêm: `business-errors.ts` (7 mã), `api-tags.ts` (2 tag), `permission.enum.ts`, `role-permissions.ts` (4 Quyền). `cod-collections-migration.e2e-spec.ts` bỏ FK mới trước khi lùi bảng, assertion giữ nguyên.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

### 4.6 Review gaps

Không có gap nào.

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Người mua không gửi hàng thì Đổi trả ở `recorded` mãi và đơn không Hoàn tất; ticket không có thao tác đóng yêu cầu | medium | chủ dự án |
| 2 | Đơn Hoàn hàng đã chỉnh tồn bằng tay trước migration vẫn hiện trong danh sách chờ: rà trước khi xác nhận | medium | người deploy |
| 3 | `requestFullRefund`, `requestPaymentRefund` chưa có nơi gọi | low | Ticket 106, 29 |
| 4 | Chưa phát sự kiện và email Hoàn tiền | low | Ticket 35 |
| 5 | Migration thêm CHECK và FK trên `orders`, `inventory_movements`: khoá bảng ngắn khi chạy | low | người deploy |
| 6 | Không kiểm được PR khác của Ticket 34: `gh pr list` không dùng được ở môi trường này | low | chủ repo |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| Không có (chỉ DB test của worktree) | 2027-01-01 | — | — |

## 7. Re-run

```bash
npx vitest run --project app src/modules/returns-refunds src/modules/checkout src/modules/payment src/modules/inventory
npx vitest run --config ./vitest.config.e2e.ts test/admin/returns-refunds test/admin/checkout/admin-order-restock test/system/returns-refunds
```
