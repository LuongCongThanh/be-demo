# 51-order-stock-movements-and-inventory-history: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [51-order-stock-movements-and-inventory-history](../../../docs/supporting/plan/tasks/done/51-order-stock-movements-and-inventory-history.md) — Movement khi trừ kho cho đơn, danh sách Tồn kho và lịch sử biến động |
| Code | `feature/51-order-stock-movements-and-inventory-history` — commits: `git log --oneline --grep "(51)"` |
| Date | 2026-12-21 |
| Mode | full (slices S1–S3) |
| Results | unit 838/838 · e2e 545/545 (5 skipped sẵn có) · real API — |

## 1. Summary

AC01–AC12 đạt, không AC nào bị chặn. Đơn COD ghi mỗi Biến thể một movement `SALE` gắn `order_id`, actor null, trong cùng giao dịch trừ kho. Thêm `GET /admin/inventory` (tìm SKU/tên không phân biệt dấu, `availableBelow`, phân trang trong DB) và `GET /admin/inventory/movements` (lọc Biến thể, khoảng thời gian, loại; kèm SKU, họ tên người thực hiện). `inventory` đọc `catalog`, `user-profile` qua Port ghép ở composition root (Q1, ADR 0035). Breaking Change: `reason` của adjust thành enum cố định, kèm `note`; `onShelfQuantity` đổi thành `stockQuantity`; route Tồn kho dùng Quyền `OPERATIONS_INVENTORY_VIEW`/`MANAGE` (Admin, Staff) thay Quyền Sản phẩm.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Movement `SALE` mỗi Biến thể của đơn COD | `inventory.service.spec.ts`, TC-INV-001, 002 | be_demo_test | ✅ | `evidence/<KEY>/e2e/AC01/` |
| AC02 | Checkout không đổi | `checkout.e2e-spec.ts`, OpenAPI diff | be_demo_test | ✅ | `logs/gate/verify/summary.md` (`e2e`) |
| AC03 | Port + ADR 0035, không import ngược | `cap:boundaries` | — | ✅ | `logs/gate/verify/summary.md` |
| AC04 | Lý do cố định + `note`; Staff thao tác | `inventory.dto.spec.ts`, `admin-inventory.service.spec.ts`, TC-INV-003, 004 | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | Response DTO `stockQuantity`… | `admin-inventory.service.spec.ts`, TC-INV-005 | be_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | Danh sách Tồn kho, `q`, ngưỡng, phân trang | `inventory-overview.service.spec.ts`, `variant-directory.query.spec.ts`, TC-INV-007..009 | be_demo_test | ✅ | `…/e2e/AC06/` |
| AC07 | Sổ biến động, lọc, `sku`, `actorName` | TC-INV-010 | be_demo_test | ✅ | `…/e2e/AC07/` |
| AC08 | Quyền, 401/403/400 | `role-permissions.spec.ts`, TC-INV-011 | be_demo_test | ✅ | `…/e2e/AC08/` |
| AC09 | Unit service với fake Port | `inventory-overview.service.spec.ts` | — | ✅ | `logs/gate/verify/summary.md` (`tests`) |
| AC10 | OpenAPI, contract | `swagger:check`, `e2e:contract-report` | — | ✅ | `logs/gate/verify/summary.md` |
| AC11 | Docs, traceability, report | `conventions:check` | — | ✅ | `logs/gate/verify/summary.md` |
| AC12 | id không phải UUID → 400 | TC-INV-006 | be_demo_test | ✅ | `…/e2e/AC12/` |

Evidence index: `evidence/<KEY>/INDEX.md`. Look first: `e2e/AC06/` (lọc ngưỡng với Hàng chờ xuất) và `e2e/AC07/` (thứ tự, lọc `from`/`to`).

### Verification

Gate: `.delivery/<KEY>/logs/gate/verify/summary.md`, `verification.json` (VERIFICATION OK). `npm test` 98 file, `npm run test:e2e` 57 file đạt. `script:migrate-drift` trước đây luôn đỏ trên Windows vì `dt` chạy lệnh qua `cmd.exe` mà lệnh viết bằng bash: theo quyết định của user, lệnh chuyển vào `scripts/check-migrate-drift.sh` (cùng kiểm DB `*_test`), `delivery.config.json` gọi `bash scripts/check-migrate-drift.sh`; `script:tooling-tests` chạy vì `scripts/` đổi.

Một lần chạy toàn bộ e2e: `test/system/checkout-race.e2e-spec.ts` timeout `beforeAll` (10 s, tạo app); chạy riêng 7/8 lần đạt, lần chạy toàn bộ thứ hai đạt. Lỗi ở dựng app dưới tải, không ở assertion.

Assertion đổi có lý do: e2e checkout gửi `reason: 'DAMAGED'` + `note` (enum mới); cleanup của 4 spec xoá movement trước đơn vì FK `RESTRICT` (Q12); spec Kiểm kê so `type`/`reason`/`note` thay chuỗi lý do cũ.

## 3. External requests

None.

## 4. Code review

Mode: main (hai lượt riêng trong phiên chính, Standards lưu trước Spec; cùng ngữ cảnh đã viết code). Base `HEAD` 49739567, diff `logs/review-standards.diff`. Báo cáo: `logs/review-standards.md`, `logs/review-spec.md`. Không vòng sửa (0 finding đổi code).

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | LOW | `catalog/data/variant-directory.query.ts:31` | `escapeLike` lặp `product-search.query.ts:95` | ADR 0029 (không import `data/` feature khác) | reported: gom về `catalog/utils/` khi có chỗ dùng thứ ba |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `docs/canonical/testing/traceability.md` | Spec nói sửa dòng US-702 nhưng bảng chưa có | AC11 | reported: thêm dòng US-702 (Task 51) |
| P2 | possibly wrong | `admin-inventory.service.ts` | `availableQuantity` nay kẹp 0 (BR-INV-02) | AC05 | reported: thay đổi hành vi có chủ ý |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-INV-001 đọc movement thật (type, orderId, delta, before/after, actor null); TC-INV-002 409 + 0 movement | yes | — |
| AC02 | checkout e2e toàn file; OpenAPI chỉ đổi `/admin/inventory*` | yes | — |
| AC03 | `cap:boundaries` | yes | — |
| AC04 | dto spec bảng lý do × note; TC-INV-003 400; TC-INV-004 actor từng dòng | yes | — |
| AC05 | TC-INV-005 `toEqual` đủ 4 trường | yes | — |
| AC06 | TC-INV-007 id theo `q` có/không dấu, SKU; TC-INV-008 đúng tập dưới ngưỡng 3 và 4; TC-INV-009 2 trang đủ 3, sắp `sku` | yes | — |
| AC07 | TC-INV-010 3 dòng theo thứ tự, `sku`, `actorName`; lọc `type`, `from`, `to` | yes | — |
| AC08 | TC-INV-011; role-permissions spec | yes | — |
| AC09 | overview service spec 4 test trên kết quả | yes | — |
| AC10 | swagger, contract report | yes | — |
| AC11 | conventions (traceability) | yes | — |
| AC12 | TC-INV-006 5 request → 400 | yes | — |

### 4.4 Scope

`check-scope` OK (planned 49, plumbing 22, shared 0). Shared trong plan: `permission.enum.ts`, `role-permissions.ts`, `api-tags.ts`, `catalog.service.ts` (hàm cũ giữ; cart, checkout e2e đạt), `user-profile.module.ts` (export `UserProfileService` lần đầu), `app.module.ts`, `delivery.config.json` + `scripts/check-migrate-drift.sh` (user quyết ở verify).

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-21 | Sửa lệnh `migrate-drift` trong ticket này | `delivery.config.json`, `scripts/check-migrate-drift.sh` | verify gate `script:migrate-drift`, `script:tooling-tests` |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Breaking Change cho client Back-office: `reason` enum + `note`, `stockQuantity`, Quyền Tồn kho mới | medium | FE Back-office |
| 2 | Movement cũ chuyển trong migration: Kiểm kê → `STOCK_COUNT`/`COUNT_CORRECTION`, còn lại → `ADJUSTMENT`/`OTHER`, `note` = lý do cũ | low | — |
| 3 | Timestamp migration `20261221100000` phải đặt lại sau rebase cuối lên `origin/dev` nếu `dev` có migration mới hơn | low | ship |
| 4 | `CANCEL_RESTOCK`, `RETURN_RESTOCK`, `RETURN_TO_SENDER` có trong enum, chưa luồng nào ghi | low | Ticket 31, 34 |
| 5 | `checkout-race` timeout `beforeAll` một lần khi chạy toàn bộ e2e | low | — |

## 6. Data left on shared environments

None (chỉ DB `be_demo_test` cục bộ).

## 7. Re-run

```bash
bash scripts/check-migrate-drift.sh
npx vitest run src/modules/inventory src/modules/catalog/data src/security/contracts/role-permissions.spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/admin/inventory test/storefront/checkout/checkout.e2e-spec.ts test/system/checkout-race.e2e-spec.ts test/storefront/catalog/suits.e2e-spec.ts
```
