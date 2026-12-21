# 105-remove-guest-checkout: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [105-remove-guest-checkout](../../../docs/supporting/plan/tasks/done/105-remove-guest-checkout.md) — Bỏ giỏ và checkout cho Khách vãng lai, sửa hai lỗi còn lại của giỏ |
| Code | `feature/105-remove-guest-checkout` — commits: `git log --oneline --grep "(105)"` |
| Date | 2026-12-21 |
| Mode | full (slices S1–S3) |
| Results | unit 809/809 · e2e 536/539 (3 skipped có từ trước) · real API — |

## 1. Summary

Cả 11 AC đạt. Giỏ chỉ còn `/cart/me*` và checkout dùng `@AuthorizeAccountType('CUSTOMER')`: không token → 401, sai loại Tài khoản → 403, Tài khoản Vô hiệu hoá → 401. Đã gỡ `X-Cart-Session`, `POST /cart/merge`, giỏ vãng lai cùng TTL, `OptionalCustomerAuthGuard` và kênh đồng ý `CHECKOUT`. Hai migration: `account_only_carts` xoá giỏ vãng lai rồi đặt `carts.user_id NOT NULL` (Q1); `account_only_checkout` thêm CHECK `NOT VALID` cho Tính thử mới (Q2) và bỏ `CHECKOUT` (Q3). Gộp 70: giỏ từ chối Biến thể không mua được qua `CatalogService.assertVariantSellable` (Q7). Gộp 72: `itemId` sai định dạng → 400.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Bỏ giỏ vãng lai, `X-Cart-Session`, gộp giỏ; route giỏ chỉ cho `CUSTOMER` | `test/storefront/cart/cart.e2e-spec.ts`: TC-CART-001..003 | DB `be_demo_test` | ✅ | `evidence/105-remove-guest-checkout/unit/AC01/` |
| AC02 | Checkout chỉ cho `CUSTOMER` Hoạt động; bỏ nhánh vãng lai, kênh `checkout`, sửa tag | `test/storefront/checkout/checkout.e2e-spec.ts`: TC-CHK-001..003 | `be_demo_test` | ✅ | `evidence/105-remove-guest-checkout/unit/AC02/` |
| AC03 | Giỏ và Tính thử mới có chủ; đơn, lượt Voucher mới gắn `user_id`; lịch sử giữ nguyên | `checkout.spec.ts` TC-CHK-004; e2e TC-CHK-005, TC-CART-009, quote CHECK | `be_demo_test` | ✅ | `evidence/105-remove-guest-checkout/unit/AC03/` |
| AC04 | Không chuyển TTL giỏ vãng lai sang giỏ Khách hàng | TC-CART-004 (không `sessionId`, `expiresAt`) | `be_demo_test` | ✅ | `evidence/105-remove-guest-checkout/unit/AC04/` |
| AC05 | Tài liệu kiến trúc: account-only là mục tiêu | `step:script:conventions` + review Spec | — | ✅ | `logs/gate/verify/summary.md` |
| AC06 | Traceability phản ánh rule mới; cột Test BR-CRT-01, BR-ORD-12 | `step:script:conventions`; `PASS` ghi ở commit đóng Ticket | — | ✅ | `logs/gate/verify/summary.md` |
| AC07 | E2E chuyển sang Khách hàng đăng nhập; 401; Vô hiệu hoá không đặt đơn | TC-CHK-006; 6 spec e2e viết lại | `be_demo_test` | ✅ | `evidence/105-remove-guest-checkout/unit/AC07/` |
| AC08 | ADR 0027 `implementation: done` | review Spec | — | ✅ | `docs/canonical/adr/0027-customer-account-required-to-buy.md` |
| AC09 | (70) Biến thể của Sản phẩm không bán → 404, giỏ không đổi | TC-CART-005..007, TC-CART-010 | `be_demo_test` | ✅ | `evidence/105-remove-guest-checkout/unit/AC09/` |
| AC10 | (72) `itemId` không phải UUID không trả 500 | TC-CART-008 (PATCH, DELETE → 400) | `be_demo_test` | ✅ | `evidence/105-remove-guest-checkout/unit/AC10/` |
| AC11 | OpenAPI sạch; `lint`, `typecheck`, `test`, `test:e2e` đạt | `step:script:swagger`; `npm test`, `npm run test:e2e` | — | ✅ | `logs/gate/verify/summary.md` |

Evidence index: `evidence/105-remove-guest-checkout/INDEX.md`. Look first: hai migration trong `prisma/migrations/20261221*`, `cart.controller.ts`, `checkout.controller.ts`.

### Verification

Gate: `.delivery/105-remove-guest-checkout/logs/gate/verify/summary.md`, `.delivery/105-remove-guest-checkout/verification.json`. Mọi bước bắt buộc GREEN, gồm `migrate-drift` và `e2e-contract-report`; `tooling-tests`, `agents` không áp dụng. Migration chạy trên `be_demo_test` bằng `prisma migrate deploy`; DB dev không bị chạm. Chạy đủ ngoài gate: `npm test` 809/809, `npm run test:e2e` 536 đạt, 3 skipped có từ trước (Ticket 73 và hai case khác). Lần chạy đầu `test:e2e` đỏ 8 case ở `checkout-race`, `inventory`, `contract-operation-recorder` (còn gọi checkout/giỏ không đăng nhập); đã chuyển sang Khách hàng, xanh.

## 3. External requests

- Storefront phải bắt đăng nhập trước khi thêm vào giỏ và phát hành cùng đợt (Q6). Backend merge vào `dev` bình thường; chủ repo phối hợp lúc release `main`. Trạng thái: chờ Storefront.

## 4. Code review

Mode `parallel`: hai worker mới, chỉ đọc (`logs/review-standards.md`, `logs/review-spec.md`). Sửa 1 vòng, gate `review-r1` GREEN.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | smell | `cart.service.ts:57-59` | Hai lần đọc catalog (assert, rồi lấy giá) | code-review §4F | reported |
| S2 | smell | `schema.prisma:95-101` | `prisma format` căn lại `Product`, ngoài phạm vi | code-review §4A | fixed (hoàn tác) |
| S3 | pre-existing | `cart.controller.ts:13` | `@ApiTags('Cart')` chuỗi rời | `api-tags.ts` | reported |
| S4 | pre-existing | `checkout.model.ts` | `userId` nullable cho lịch sử, có chủ ý | — | reported |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | `modules/ordering.md:90` | Còn "Ticket 105 gỡ" như việc tương lai | AC05 | fixed |
| P2 | missing | `modules/auth.md` | Không đổi; dòng 99, 184 đã account-only | AC05 | reported (đã rà) |
| P3 | missing | ticket `## Kết quả` | Kiểm kê giỏ xoá | AC03, Q1 | reported: ghi ở commit đóng |
| P4 | missing | migration | Không test bản thân migration; drift + e2e kiểm schema sau | AC02, AC03 | reported |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `cart.e2e-spec.ts:83-98` 404, 401, 403 | yes | |
| AC02 | `checkout.e2e-spec.ts:182-196` 401, 403 | yes | bỏ enum `CHECKOUT`: typecheck, drift |
| AC03 | `cart.e2e-spec.ts:101-103`, `checkout.e2e-spec.ts:113,161-165,199-204`, `checkout.spec.ts:218-219` | yes | migration: P4 |
| AC04 | `cart.e2e-spec.ts:112-115` | yes | |
| AC05, AC08 | review Spec, grep | yes | |
| AC06 | `PASS` ở commit đóng | yes | |
| AC07 | `checkout.e2e-spec.ts:194-196` | yes | |
| AC09 | `cart.e2e-spec.ts:179-199`, `cart.service.spec.ts:59-67`, `prisma-purchasable-variant.repository.spec.ts:25` | yes | |
| AC10 | `cart.e2e-spec.ts:222-227` | yes | |
| AC11 | gate verify, `npm test`, `npm run test:e2e` | yes | |

### 4.4 Scope

`check-scope` OK. Shared: `api-tags.ts` (một mô tả tag), Prisma schema + 2 migration. Ngoài plan ban đầu, thêm vào plan vì AC07: `test/system/checkout-race.e2e-spec.ts`, `test/system/contract-operation-recorder.e2e-spec.ts`, `test/admin/inventory/inventory.e2e-spec.ts`, `docs/canonical/conventions/error-logging-conventions.md`, `docs/canonical/adr/README.md`.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| R1 | API breaking: client cũ gọi `/cart`, `/cart/items*`, `/cart/merge` hoặc checkout không token nhận 404/401 | high | chủ repo, Storefront |
| R2 | Migration xoá mọi giỏ vãng lai khi deploy (Q1); số dòng in qua `RAISE NOTICE` | medium | chủ repo |
| R3 | `account_only_checkout` dừng nếu DB thật có consent kênh `CHECKOUT` (code chưa từng ghi) | low | chủ repo |
| R4 | Bản thân migration không có test riêng (P4); kiểm kê số giỏ xoá chỉ có khi deploy (P3) | low | chủ repo |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | — | Không có môi trường dùng chung | — |

## 7. Re-run

```bash
set -a && . ./.env.test && set +a && npx prisma migrate deploy --config prisma7.config.ts
npx vitest run src/modules/cart src/modules/checkout src/modules/catalog/data/prisma-purchasable-variant.repository.spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/storefront/cart/cart.e2e-spec.ts test/storefront/checkout/checkout.e2e-spec.ts test/storefront/catalog/suits.e2e-spec.ts test/system/checkout-race.e2e-spec.ts test/system/contract-operation-recorder.e2e-spec.ts test/admin/inventory/inventory.e2e-spec.ts
npm test && npm run test:e2e
```
