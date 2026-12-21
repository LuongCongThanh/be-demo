# 55-checkout-transaction-hardening: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [55-checkout-transaction-hardening](../../../docs/supporting/plan/tasks/done/55-checkout-transaction-hardening.md) — Gia cố transaction đặt đơn: thứ tự khoá, khoá và đóng giỏ, sinh lại Mã đơn, bỏ import thừa |
| Code | `fix/55-checkout-transaction-hardening` — commits: `git log --oneline --grep "(55)"` |
| Date | 2026-12-21 |
| Mode | full (slices S1–S3) |
| Results | unit 844/844 · e2e 551/553 (2 skipped có từ trước) · real API — |

## 1. Summary

Cả 12 AC đạt. Giá khuyến mãi khoá `product_variants` theo `ORDER BY id` như checkout (55). Sau khi khoá Tính thử, đặt đơn COD khoá giỏ `ACTIVE` của người mua và trừ đúng Biến thể, số lượng đã đặt qua `CartService.checkOutOrderedItems`; giỏ `CHECKED_OUT` khi hết dòng (87, Q1 mới, Q3). Trùng `order_number` lùi về savepoint và sinh Mã đơn khác, tối đa 3 lần; hết lượt → 500 (91, Q2, Q6). `CheckoutModule` không còn import `PaymentModule` (92, Q5). API, route và Swagger không đổi.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | `lockVariants` khoá theo `ORDER BY id` | `test/system/sale-price-lock-order.e2e-spec.ts`: TC-LOCK-001 (đỏ trên HEAD, xem `logs/s1-red.log`) | DB `be_demo_test` | ✅ | `evidence/55-checkout-transaction-hardening/e2e/AC01-AC02/` |
| AC02 | Rà `FOR UPDATE` trên `product_variants`/`inventory_levels` | danh sách rà bên dưới; TC-LOCK-001 | — | ✅ | mục *Danh sách đã rà* |
| AC03 | Giá KM hai Biến thể song song đặt đơn thứ tự ngược, không deadlock | TC-LOCK-002 (5 vòng, 10 request đều 201) | `be_demo_test` | ✅ | `evidence/55-checkout-transaction-hardening/e2e/AC03/` |
| AC04 | Hành vi và Swagger không đổi | `step:script:swagger`; `openapi:write` không diff; e2e đầy đủ xanh | — | ✅ | `logs/gate/verify/summary.md`, `logs/full-suite.md` |
| AC05 | Đặt đơn xong đọc lại giỏ: không còn `ACTIVE` | `test/storefront/checkout/checkout.e2e-spec.ts`: TC-CHK-007 (giỏ chỉ có dòng đã đặt → đóng), TC-CHK-010 (dòng khác ở lại, giỏ `ACTIVE`) | `be_demo_test` | ✅ | `evidence/55-checkout-transaction-hardening/e2e/AC05/` |
| AC06 | Checkout khoá `carts` theo ADR 0009 rồi `CHECKED_OUT` | `cart.service.spec.ts` TC-CART-011..014; `checkout.spec.ts` TC-CHK-008 | — | ✅ | `evidence/55-checkout-transaction-hardening/e2e/AC06/` |
| AC07 | Sửa giỏ và đặt đơn cùng lúc không lệch quote | `test/system/checkout-race.e2e-spec.ts`: TC-CHK-009 (3 vòng) | `be_demo_test` | ✅ | `evidence/55-checkout-transaction-hardening/e2e/AC07/` |
| AC08 | Bỏ "partial" của ADR 0009 | `step:script:conventions`; review Spec | — | ✅ | `docs/canonical/adr/0009-cart-row-lock-over-optimistic-version.md` |
| AC09 | Bộ sinh qua provider; repo báo riêng trùng `order_number`; thử ≤ 3 lần | `checkout.spec.ts` TC-ORDNO-001..003; `random-order-number.generator.spec.ts` TC-ORDNO-006 (định dạng, BR-ORD-03) | — | ✅ | `evidence/55-checkout-transaction-hardening/e2e/AC09/` |
| AC10 | Trùng lần đầu → 201 mã khác; 3 lần → lỗi, không ghi gì; `quote_id` vẫn 409 | `test/system/checkout-order-number.e2e-spec.ts` TC-ORDNO-004..005; TC-ORDNO-003 | `be_demo_test` | ✅ | `evidence/55-checkout-transaction-hardening/e2e/AC10/` |
| AC11 | Sửa 04-data-flows §7 | `step:script:conventions`; review Spec | — | ✅ | `docs/canonical/architecture/04-data-flows.md` §7 |
| AC12 | Bỏ `PaymentModule` khỏi `CheckoutModule`; app khởi động thiếu env cổng | `grep -rn PaymentModule src/modules/checkout` rỗng; `step:e2e` (`.env.test` không có biến VNPay/MoMo) | — | ✅ | `logs/gate/verify/summary.md` |

Evidence index: `evidence/55-checkout-transaction-hardening/INDEX.md`. Look first: TC-LOCK-001 (cách ép quét tuần tự), TC-CHK-009, TC-ORDNO-005.

**Danh sách đã rà (AC02)** — `FOR UPDATE` trên `product_variants`: `PrismaSalePriceRepository.lockVariants` (nhiều dòng, thiếu thứ tự → sửa); `PrismaPurchasableVariantRepository.findPurchasable` (nhiều dòng, `ORDER BY id`); `PrismaProductRepository.findVariant` (một dòng). Trên `inventory`: `PrismaInventoryRepository.findLevels` (nhiều dòng, `ORDER BY variant_id`, khoá chính của bảng). Không có `UPDATE` nhiều dòng nào khác trên hai bảng này.

### Verification

Gate: `.delivery/55-checkout-transaction-hardening/logs/gate/verify/summary.md`, record `verification.json` (`VERIFICATION OK`). Bộ đầy đủ theo tiêu chí ticket: `logs/full-suite.md` (`build`, `test`, `test:e2e`, `openapi:write`). Optional skip: `script:tooling-tests` (không đổi `scripts/`, `.husky/`), `script:e2e-contract-report` (không đổi controller/DTO). Assertion chính: `sale-price-lock-order.e2e-spec.ts` `expect(highFree)`, `checkout-order-number.e2e-spec.ts` các `count` sau `expect(500)`.

## 3. External requests

—

## 4. Code review

Mode `main`: hai lượt Standards và Spec riêng trong phiên chính, không worker (phiên chính đã viết code nên chung ngữ cảnh). Base `HEAD` (`b5fa2136`). Báo cáo: `logs/review-standards.md`, `logs/review-spec.md`. Một vòng sửa (`logs/gate/review-r1/`), verify và evidence chạy lại sau đó.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | minor | `src/modules/checkout/data/prisma-order.repository.ts:24` | `$executeRawUnsafe` cho SAVEPOINT; chỗ duy nhất trong `src/` | raw SQL dùng tagged template | fixed (r1) |
| S2 | major | `src/modules/checkout/services/contracts/order-number.port.ts` | Tên `.generator.ts` sai hậu tố R7 | coding-style R7 | fixed (trước review, `conventions:check`) |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `src/modules/cart/services/cart.service.ts:42` | Đóng giỏ không so dòng giỏ với Tính thử | AC06 | fixed (Q1 mới sau PR #338: chỉ bỏ dòng đã đặt) |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01, AC02 | TC-LOCK-001 | yes | đỏ trên HEAD |
| AC03 | TC-LOCK-002 | yes | hồi quy; HEAD không tái hiện ổn định |
| AC04 | `step:script:swagger`, e2e đầy đủ | yes | |
| AC05 | TC-CHK-007, TC-CHK-010 | yes | đọc DB và `GET /cart/me` |
| AC06 | TC-CART-011..014, TC-CHK-008 | yes | unit; DB qua TC-CHK-007/009/010 |
| AC07 | TC-CHK-009 | yes | 3 vòng song song |
| AC08, AC11 | `step:script:conventions` + đọc diff tài liệu | yes | |
| AC09 | TC-ORDNO-001..003, TC-ORDNO-006 | yes | TC-ORDNO-006 thêm khi đóng Ticket cho dòng traceability BR-ORD-03 |
| AC10 | TC-ORDNO-004..005, TC-ORDNO-003 | yes | Postgres thật, savepoint |
| AC12 | `step:e2e`, grep | yes | |

### 4.4 Scope

`check-scope`: OK (planned 29, plumbing 17, shared 0). File test dùng chung `test/support/create-test-app.ts`: thêm option `orderNumberGenerator`, mặc định giữ provider thật; mọi spec e2e xanh. Ngoài plan ban đầu, đã thêm vào plan: `docs/canonical/conventions/module-architecture-conventions.md`, `.claude/rules/module-architecture.md` (chiều gọi `checkout → cart`), `docs/canonical/architecture/12-configuration.md` (ghi chú `PaymentModule`).

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-21 | Repair khi đóng Ticket: dòng traceability BR-ORD-03 (P0) cần test định dạng Mã đơn; review hai trục trên diff repair, 0 finding | `src/modules/checkout/data/random-order-number.generator.spec.ts` | TC-ORDNO-006 |
| 2026-12-21 | Người dùng (sau PR #338): đặt đơn chỉ bỏ dòng đã đặt khỏi giỏ, giỏ đóng khi hết dòng; khoá giỏ sau Tính thử | `cart.service.ts`, `cart.repository.ts`, `prisma-cart.repository.ts`, `place-cod-order.service.ts`, ADR 0009, `04-data-flows.md`, `modules/cart.md`, `modules/ordering.md` | TC-CART-011..014, TC-CHK-007..010 |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Tính thử vẫn nhận `items` từ client: đơn có Biến thể không nằm trong giỏ thì giỏ không đổi dòng đó | thấp | nối Tính thử với giỏ là việc sau |
| 2 | Sửa giỏ đang chờ khoá khi đơn vừa đóng giỏ trả `404 Cart not found` (hành vi có sẵn của `lockActiveCart`) | thấp | client gọi lại, sẽ có giỏ mới |
| 3 | TC-LOCK-002 không tái hiện deadlock ổn định trên HEAD (planner thường quét theo index, đã theo `id`); TC-LOCK-001 mới là test đỏ trên HEAD | thông tin | — |
| 4 | Ticket 29 phần 02 sẽ thêm lại `PaymentModule` vào `CheckoutModule` | thông tin | Ticket 29 |

## 6. Data left on shared environments

—

## 7. Re-run

```bash
npx vitest run src/modules/cart/services/cart.service.spec.ts src/modules/checkout/services/checkout.spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/system/sale-price-lock-order.e2e-spec.ts test/system/checkout-order-number.e2e-spec.ts test/system/checkout-race.e2e-spec.ts test/storefront/checkout/checkout.e2e-spec.ts test/storefront/cart/cart.e2e-spec.ts test/admin/catalog/sale-prices.e2e-spec.ts
```
