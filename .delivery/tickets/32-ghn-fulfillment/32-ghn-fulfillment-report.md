# 32-ghn-fulfillment: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [32-ghn-fulfillment](../../../docs/supporting/plan/tasks/todo/32-ghn-fulfillment.md) — Bàn giao và tạo Vận đơn GHN |
| Code | `feature/32-ghn-fulfillment` — commits: `git log --oneline --grep "32-ghn-fulfillment"` |
| Date | 2026-12-24 |
| Mode | full (slices S1, S2) |
| Results | unit 1212/1212 · e2e 728/728 (1 skip có sẵn) · real API 0/0 (không chạy) |

## 1. Summary

Cả 7 AC đạt bằng test local; không AC nào bị chặn. Staff bàn giao đơn `PACKING` qua `POST /admin/orders/:id/hand-over` (202); worker tạo Vận đơn GHN qua outbox, rồi chuyển T10 và xoá Hàng chờ xuất trong một giao dịch. GHN từ chối thì đơn giữ `PACKING` với một Cờ `shipment_creation_failed`; GHN không trả lời thì Vận đơn `creation_unknown` và outbox thử lại. Huỷ đơn bị chặn khi Vận đơn đang tạo; Vận đơn tạo xong cho đơn đã huỷ thì được huỷ ở GHN kèm Cờ `shipment_exception`. GHN thật chưa được gọi: mọi test dùng `FakeGhnClient`, nên payload 2 cấp chỉ được kiểm với sandbox ở lần nghiệm thu (mục 5).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Bảng `order_flags` | `test/system/order-flags-shipments-migration.e2e-spec.ts:39`, TC-SHP-001; `prisma-order-flag.repository.spec.ts` | test DB, rollback mỗi test | ✅ | `evidence/32-ghn-fulfillment/e2e/AC01/tc-shp-001/` |
| AC02 | Bảng `shipments` | `test/system/order-flags-shipments-migration.e2e-spec.ts:51`, TC-SHP-002; `prisma-shipment.repository.spec.ts` | test DB, rollback mỗi test | ✅ | `evidence/32-ghn-fulfillment/e2e/AC02/tc-shp-002/` |
| AC03 | Bàn giao 202, tạo Vận đơn nền, `client_order_code` = Mã đơn, COD | `test/admin/checkout/order-handover.e2e-spec.ts:59` TC-SHP-003, `:76` TC-SHP-004; `order-handover.service.spec.ts`, `ghn-http.client.spec.ts`, `shipment-creation.service.spec.ts` | đơn COD fixture, `FakeGhnClient` | ✅ | `evidence/32-ghn-fulfillment/e2e/AC03/` |
| AC04 | T10 + xoá Hàng chờ xuất cùng giao dịch | `test/system/shipment-handover.e2e-spec.ts:83` TC-SHP-005, `:101` TC-SHP-006; `order-transitions.spec.ts`, `inventory.service.spec.ts`, `handover-completion.service.spec.ts` | app + worker, `FakeGhnClient` | ✅ | `evidence/32-ghn-fulfillment/e2e/AC04/` |
| AC05 | GHN từ chối → `PACKING` + Cờ; không trả lời → `creation_unknown` | `test/system/shipment-handover.e2e-spec.ts:114` TC-SHP-007, `:127` TC-SHP-008 | `FakeGhnClient` answers `rejected`, `unavailable` | ✅ | `evidence/32-ghn-fulfillment/e2e/AC05/` |
| AC06 | Bàn giao lại dùng lại Vận đơn, không tạo trùng | `test/system/shipment-handover.e2e-spec.ts:139` TC-SHP-009, `:159` TC-SHP-010; `test/system/shipment-handover-race.e2e-spec.ts:51` TC-SHP-011 | hai request đồng thời | ✅ | `evidence/32-ghn-fulfillment/e2e/AC06/` |
| AC07 | T9 bị chặn khi đang tạo; Vận đơn của đơn đã huỷ được huỷ ở GHN | `test/admin/checkout/order-handover.e2e-spec.ts:91` TC-SHP-012; `test/system/shipment-handover.e2e-spec.ts:170` TC-SHP-013; `staff-order-transitions.service.spec.ts` | `FakeGhnClient` answer `lost` | ✅ | `evidence/32-ghn-fulfillment/e2e/AC07/` |

Evidence index: `evidence/32-ghn-fulfillment/INDEX.md`. Look first: `test/system/shipment-handover.e2e-spec.ts` (luồng worker đầy đủ) và `src/modules/checkout/services/handover-completion.service.ts`.

### Verification

Gate: `.delivery/32-ghn-fulfillment/logs/gate/verify/summary.md` (GATE GREEN, 15 bước) và `.delivery/32-ghn-fulfillment/verification.json`. Chạy thêm ngoài gate: `npm test` 126 file / 1212 test, `npm run test:e2e` 83 file / 728 test, đều xanh (worker đổi import nên chạy cả suite).

- Real API: không chạy. GHN sandbox cần token và shop của người dùng; ticket gửi địa chỉ 2 cấp theo quyết định ở spec Q5, và Ticket 129 xử lý nếu sandbox từ chối.
- Không có ngoại lệ được chấp nhận, không test đỏ có sẵn.
- `scripts/check-traceability.ts` đổi (nhận mã `Mục x.y`) nên `script:tooling-tests` chạy và xanh.

## 3. External requests

Không có.

## 4. Code review

How it ran (`check-report` needs every row; one line each):

| | |
| --- | --- |
| Base | `HEAD` aaf4744d (chưa commit code của ticket) |
| Diffs | `review-standards.diff` 3447 dòng (code, test, docs); `review-spec.diff` 1470 dòng (`src`, `prisma`, không spec) |
| Mode | main: hai lượt riêng trong phiên đã viết code, Standards lưu trước Spec; có chung ngữ cảnh với người viết |
| Standards sources | `CONTRIBUTING.md`, `docs/canonical/conventions/`, `docs/canonical/testing/` |
| Spec inputs | spec, plan, `docs/openapi/openapi.json`; `userRequested` rỗng |
| Mechanical checks | check-state OK, check-test-design OK (7 AC), check-ac-trace OK, check-scope OK (73 planned, 0 shared), cap:boundaries GREEN |
| Rounds | 0: không finding nào buộc sửa code |

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | nit | `handover-completion.service.spec.ts` ("registers itself…") | test wiring không mang mã luật | strategy.md *Tên test* | reported: không kiểm luật nào |
| S2 | nit | `prisma-admin-order.repository.ts` (`findShipmentSource`), `order-handover.service.ts:35` | `total` BigInt → Number → BigInt | tiền là BigInt | reported: an toàn dưới 2^53, giống model hiện có |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `shipment-creation.service.ts:46`, `ghn-http.client.ts:80` | gửi lại sau khi mất phản hồi dựa vào GHN trả `order_code` cũ cho mã trùng (`research.md:17`), chưa thử sandbox; nếu GHN trả 4xx thì ghi `creation_failed` + Cờ sai | AC06 | gap G1 |
| P2 | missing | `order-transitions.ts:42` | `allowedActions` của đơn `PACKING` không có thao tác bàn giao | không có AC (ordering.md §4) | gap G2 |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `order-flags-shipments-migration.e2e-spec.ts:39` | yes | cột, enum, partial index, FK |
| AC02 | `order-flags-shipments-migration.e2e-spec.ts:51` | yes | UK, CHECK |
| AC03 | `order-handover.e2e-spec.ts:59`, `:76`; `ghn-http.client.spec.ts` | yes | 202, `cod_amount`, outbox, audit; 404, 409 |
| AC04 | `shipment-handover.e2e-spec.ts:83`, `:101` | yes | `SHIPPING` actor SYSTEM, Hàng chờ xuất rỗng, chạy lại không đổi |
| AC05 | `shipment-handover.e2e-spec.ts:114`, `:127` | yes | một Cờ; `CREATION_UNKNOWN` không Cờ |
| AC06 | `shipment-handover.e2e-spec.ts:139`, `:159`; `shipment-handover-race.e2e-spec.ts:51` | yes với fake GHN | hành vi GHN thật: gap G1 |
| AC07 | `order-handover.e2e-spec.ts:91`; `shipment-handover.e2e-spec.ts:170` | yes | 409 `shipment_creation_pending`; GHN huỷ + Cờ |

### 4.4 Scope

`check-scope`: SCOPE OK, 73 file theo plan, 0 file dùng chung ngoài plan. File dùng chung đã duyệt ở G1: `src/worker.module.ts` (thêm `CheckoutWorkerModule` và các module `InventoryModule` cần; `outbox.e2e-spec.ts` 14/14 và toàn bộ e2e xanh), `test/support/create-test-worker.ts` (tham số `ghn` tuỳ chọn). Thêm sau G1, ghi trong plan AC07: `scripts/check-traceability.ts` nhận mã `Mục x.y` (TC-TRACE-013) để dòng traceability Mục 4.5 ghi PASS được; dòng `T10–T14` tách thành `T10` (32) và `T11–T14`.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

### 4.6 Review gaps

| # | Gap | Touches (AC id / behavior / safety / none; keep these words) | Recommendation | Decision (user, date: answer; "not asked: reason" only for none) |
| --- | --- | --- | --- | --- |
| G1 | Idempotency của GHN với `client_order_code` trùng chưa thử trên sandbox | AC06 | Chấp nhận; thử khi nghiệm thu sandbox; Ticket 128 tra `detail-by-client-code` trước khi kết luận | người dùng, 2026-12-24: chấp nhận, để Ticket 128 |
| G2 | `allowedActions` không có thao tác bàn giao | behavior | Để Ticket 33 (thao tác back-office) thêm, vì đổi enum của API | người dùng, 2026-12-24: để Ticket 33 |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Payload GHN chưa thử với sandbox. Theo ghi chú PR #359, `to_ward_name`, `to_province_name` phải đúng nguyên văn danh mục GHN: tên của danh mục 127 lệch thì mọi bàn giao thành Cờ `shipment_creation_failed`; khi đó 32 lấy tên GHN từ bảng của Ticket 129 | medium | người dùng (nghiệm thu sandbox) |
| 4 | Gói từ 20 kg (`service_type_id` 5) cần kích thước từng `items[]` (ghi chú PR #359); 32 chưa gửi, nên đơn nặng có thể bị GHN từ chối và gắn Cờ | medium | người dùng (nghiệm thu sandbox) |
| 5 | PR #359 (`docs/32-ghn-spec-notes`) bị PR này thay: phần dùng được đã đưa vào 128, 129, 130, research và fulfillment.md; người dùng tự đóng #359 | low | người dùng |
| 2 | `creation_unknown` chỉ được outbox thử lại; Đối soát theo Mã đơn là Ticket 128 | low | Ticket 128 |
| 3 | `fulfillment.shipment-created` chưa có consumer; email "Đơn đang được giao" là Ticket 35 | low | Ticket 35 |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | 2026-12-24 | Chỉ dùng test DB local `*_test`; fixture tự dọn | không còn dữ liệu |

## 7. Re-run

```bash
npm test
npx vitest run --config ./vitest.config.e2e.ts test/system/order-flags-shipments-migration.e2e-spec.ts test/admin/checkout/order-handover.e2e-spec.ts test/system/shipment-handover.e2e-spec.ts test/system/shipment-handover-race.e2e-spec.ts
npm run test:e2e
"$USERPROFILE/.agents/skills/delivering-tickets/bin/dt" slice-gate --key 32-ghn-fulfillment --label verify --trace --specs test/system/order-flags-shipments-migration.e2e-spec.ts,test/admin/checkout/order-handover.e2e-spec.ts,test/system/shipment-handover.e2e-spec.ts,test/system/shipment-handover-race.e2e-spec.ts
```
