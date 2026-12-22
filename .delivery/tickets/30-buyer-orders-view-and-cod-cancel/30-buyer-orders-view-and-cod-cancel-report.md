# 30-buyer-orders-view-and-cod-cancel: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [30](../../../docs/supporting/plan/tasks/done/30-buyer-orders-view-and-cod-cancel.md) — Khách hàng xem đơn và huỷ đơn COD |
| Code | `feature/30-buyer-orders-view-and-cod-cancel` — commits: `git log --oneline --grep "(30)"` |
| Date | 2026-12-22 |
| Mode | full (slices S1, S2) |
| Results | unit 24/24 (4 file của Ticket) · e2e 15/15 (2 spec) · real API — |

## 1. Summary

AC01–AC07 đều đạt. Khách hàng có `GET /me/orders` (phân trang, lọc `status`), `GET /orders/:code` (bản chụp lúc đặt) và `POST /orders/:code/cancel` (T7 cho đơn COD `PLACED`/`CONFIRMED`). Huỷ trả Hàng chờ xuất về Tồn kho kèm movement `CANCEL_RESTOCK`, trả lượt Voucher (`released_at`, `used_count − 1`) và ghi `order_status_histories`, đúng một lần khi gọi lặp hoặc đồng thời. Chưa có khoản thu COD để huỷ (Q7). Không có AC bị chặn.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Lịch sử đơn của mình, phân trang | `buyer-orders.e2e-spec.ts`, `buyer-orders.service.spec.ts`, TC-ORD-001 | 2 Khách hàng, 3 đơn | ✅ | `evidence/30-buyer-orders-view-and-cod-cancel/e2e/AC01/` |
| AC02 | Chi tiết theo bản chụp lúc đặt | `buyer-orders.e2e-spec.ts`, TC-ORD-002 | đổi tên + giá sau khi đặt | ✅ | `…/e2e/AC02/` |
| AC03 | Đơn Tài khoản khác 404 | `buyer-orders.e2e-spec.ts`, `buyer-orders.service.spec.ts`, TC-ORD-003 | — | ✅ | `…/e2e/AC03/` |
| AC04 | Chỉ huỷ trước Đang đóng gói | `order-transitions.spec.ts`, `buyer-orders.e2e-spec.ts`, TC-ORD-004 | trạng thái đặt bằng Prisma | ✅ | `…/e2e/AC04/` |
| AC05 | Trả tồn kèm movement, trả lượt Voucher | `inventory.service.spec.ts`, `voucher.service.spec.ts`, `buyer-orders.e2e-spec.ts`, TC-ORD-005 | 2 Biến thể, Voucher `perBuyerLimit` 1 | ✅ | `…/e2e/AC05/` |
| AC06 | Chỉ huỷ đơn của mình | `buyer-orders.e2e-spec.ts`, `buyer-orders.service.spec.ts`, TC-ORD-006 | — | ✅ | `…/e2e/AC06/` |
| AC07 | Huỷ lặp/đồng thời chỉ một lần | `test/system/order-cancel-race.e2e-spec.ts`, `buyer-orders.service.spec.ts`, TC-ORD-007 | 4 request đồng thời | ✅ | `…/e2e/AC07/` |

Evidence index: `evidence/30-buyer-orders-view-and-cod-cancel/INDEX.md`. Look first: `e2e/AC05/`, `e2e/AC07/`.

### Verification

Gate: `.delivery/30-buyer-orders-view-and-cod-cancel/logs/gate/verify/summary.md` (GATE GREEN), `verification.json`. Không bỏ check bắt buộc nào. Ngoài gate đã chạy e2e của nơi dùng code chung: `test/storefront/checkout`, `test/system/checkout-race`, `checkout-order-number`, `sale-price-lock-order`, `stock-count-confirm-race`, `test/admin/voucher`, `test/admin/inventory`, `test/storefront/catalog/suits` — 69/69. Race test chạy 3 lần liền, đều xanh.

Assertion chính: TC-ORD-005 `test/storefront/checkout/buyer-orders.e2e-spec.ts` (tồn về như trước, 2 movement, `usedCount` 0, đặt lại được với `perBuyerLimit` 1); TC-ORD-007 `test/system/order-cancel-race.e2e-spec.ts` (`[200, 409, 409, 409]`, 1 movement, 1 dòng lịch sử).

## 3. External requests

Không có.

## 4. Code review

Mode `parallel`: hai worker độc lập (Standards đọc `review-standards.diff`, Spec đọc `review-spec.diff` + test index). Báo cáo: `.delivery/30-buyer-orders-view-and-cod-cancel/logs/review-{standards,spec}.md`. Một vòng sửa; round check `review-r1` GATE GREEN.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | minor | `traceability.md:72,87,133` | Dòng BR-VCH-08, BR-INV-07, US-402 chưa PASS, Task còn ghi 31 | quality-gates.md §Ghi PASS | fixed: Task → 30; PASS ghi ở commit đóng Ticket |
| S2 | minor | `order-cancel-race.e2e-spec.ts:50` | `Promise.all` không barrier | strategy.md: "`Promise.all` sau một barrier" | fixed |
| S3 | minor | ADR 0025 §Trạng thái | thiếu `invalid_transition` | ADR 0025 liệt kê mã | fixed |
| S4 | minor | `04-data-flows.md` §4 | thiếu thứ tự khoá khi huỷ | prisma-conventions: thứ tự khoá ở 04-data-flows | fixed |
| S5 | minor | `schema.prisma` `VoucherUsage` | `order_id` (FK, dùng để trả lượt) không có index | prisma-schema: "Every FK must have an index" | fixed: `@@index([orderId])` trong migration |
| S6 | nit | `pricing.md:71` | thiếu dấu nối | văn phong | fixed |
| S7 | nit | `ordering.md:50` | link `tasks/todo/30` hỏng khi sang `done/` | R15 | fixed ở commit đóng Ticket |
| S8 | nit | `buyer-orders.service.ts:49` | message 409 có thể ghi trạng thái cũ nếu `updateStatusIf` false (gần như không xảy ra dưới `FOR UPDATE`) | — | reported |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `buyer-orders.e2e-spec.ts` | không test Voucher hết hạn/tắt vẫn trả lượt | Q13 | fixed: TC-ORD-005 mới |
| P2 | missing | `buyer-orders.e2e-spec.ts` | `totalLimit` hết lượt rồi dùng lại chưa kiểm | spec §3 | fixed: cùng test |
| P3 | missing | `buyer-orders.e2e-spec.ts` | 404 cho đơn `user_id NULL`, mã chữ thường | Q2, Q11 | fixed: TC-ORD-003 mới |
| P4 | possibly wrong | `prisma-buyer-order.repository.ts:24` | mã Voucher đọc từ Tính thử, plan ghi `voucher_usages` | plan AC02 | plan sửa: ranh giới bảng |
| P5, P6 | weak | `buyer-orders.service.spec.ts:131`, e2e `:61` | unit assert mock; trạng thái đặt bằng Prisma | AC05, AC01 | reported: kết quả thật có ở e2e |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-ORD-001 e2e (thứ tự, trang 2, `status`, 401/403/400) | yes | — |
| AC02 | TC-ORD-002 e2e (đổi tên + giá sau khi đặt) | yes | — |
| AC03 | TC-ORD-003 e2e (người khác, mã không có, chữ thường, `user_id NULL`) | yes | — |
| AC04 | TC-ORD-004 e2e + `order-transitions.spec.ts` | yes | — |
| AC05 | TC-ORD-005 e2e (tồn, movement, `released_at`, dùng lại; Voucher hết hạn) + unit | yes | — |
| AC06 | TC-ORD-006 e2e | yes | — |
| AC07 | TC-ORD-007 race (4 request sau barrier) | yes | 3 lần liền xanh |

### 4.4 Scope

`check-scope` ok. File dùng chung: `business-errors.ts` (thêm `invalid_transition`), `api-tags.ts` (tag `Storefront — Orders`), `InventoryService` (thêm `returnAwaitingDispatch`), `VoucherService` + `countUsages` (bỏ lượt đã trả). Consumer đã chạy: xem mục 2.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Bảng đặt tên `order_status_histories` (R11 đòi `@@map` số nhiều); 11-database đã sửa theo | low | Ticket 30 |
| 2 | "Huỷ khoản thu COD" chưa có gì để huỷ: chưa có `cod_collections` (Q7) | low | Ticket thêm `cod_collections` |
| 3 | Email "Đơn đã huỷ" và outbox chưa có (Q8) | medium | Ticket 35 |
| 4 | `voucher_usages` chưa có UK `order_id` và partial index `WHERE released_at IS NULL` của mục tiêu | low | — |
| 5 | DB test `be_demo_test` ở máy: đổi tên 2 dòng `_prisma_migrations` của Ticket 105 cho khớp repo (người dùng đồng ý) | low | — |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | — | Không ghi môi trường chung | — |

## 7. Re-run

```bash
set -a && . ./.env.test && set +a && npx prisma migrate deploy --config prisma7.config.ts
npx vitest run src/modules/checkout/services/buyer-orders.service.spec.ts src/modules/checkout/models/order-transitions.spec.ts src/modules/inventory/services/inventory.service.spec.ts src/modules/voucher/services/voucher.service.spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/storefront/checkout/buyer-orders.e2e-spec.ts test/system/order-cancel-race.e2e-spec.ts
```
