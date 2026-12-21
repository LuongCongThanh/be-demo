# 105-remove-guest-checkout: Plan

Spec: [105-remove-guest-checkout-spec.md](105-remove-guest-checkout-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC04, AC09, AC10 | `src/modules/cart/**`, `src/modules/catalog/services/catalog.service.ts`, `prisma/schema/schema.prisma`, migration `account_only_carts` | `cart.service.spec.ts`, `prisma-purchasable-variant.repository.spec.ts` | TC-CART-001..008 | — |
| S2 | AC02, AC03, AC07 | `src/modules/checkout/**`, `consent.model.ts`, `compliance.prisma`, migration `account_only_checkout` | `checkout.spec.ts` | TC-CHK-001..006 | S1 |
| S3 | AC05, AC06, AC08, AC11 | `docs/canonical/**`, `docs/openapi/openapi.json` | — | — | S1, S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/cart/storefront/controllers/cart.controller.ts`; xoá `src/modules/cart/storefront/decorators/cart-session.decorator.ts`, `src/modules/cart/storefront/decorators/cart-session.decorator.spec.ts`, `src/modules/cart/services/cart-merge.service.ts`; `src/modules/cart/services/cart.service.ts`, `src/modules/cart/services/cart.service.spec.ts`, `src/modules/cart/services/contracts/cart.repository.ts`, `src/modules/cart/data/prisma-cart.repository.ts`, `src/modules/cart/models/cart.model.ts`, `src/modules/cart/models/cart-view.ts`, `src/modules/cart/storefront/dto/cart-response.dto.ts`, `src/modules/cart/cart.module.ts`; xoá `test/storefront/cart/cart-merge.e2e-spec.ts`; `test/storefront/cart/cart.e2e-spec.ts`, `test/storefront/catalog/suits.e2e-spec.ts` | Chỉ còn `/cart/me*` (`@AuthorizeAccountType('CUSTOMER')`); bỏ mọi nhánh guest và gộp giỏ | — | 401/403 từ guard có sẵn |
| AC03 | `prisma/schema/schema.prisma`, `prisma/schema/enums.prisma`, `prisma/migrations/<ts>_account_only_carts/migration.sql`, `prisma/migrations/<ts>_account_only_checkout/migration.sql`, `src/modules/checkout/services/place-cod-order.service.ts`, `src/modules/checkout/services/checkout-quote.service.ts`, `src/modules/checkout/services/checkout-calculator.service.ts`, `src/modules/checkout/models/checkout.model.ts` | Q1: `DELETE` giỏ `user_id IS NULL` (dòng giỏ cascade), `user_id SET NOT NULL`; Q2: CHECK `NOT VALID`; đơn, `voucher_usages` mới có `userId` | — | — |
| AC04 | `prisma/schema/schema.prisma`, migration `account_only_carts`, `src/modules/cart/services/cart.service.ts`, `src/modules/cart/models/cart.model.ts`, `src/modules/cart/storefront/dto/cart-response.dto.ts` | Bỏ `session_id`, `expires_at`, `carts_guest_expiry_idx`, `carts_owner_check`, `CART_TTL_MS`; giá trị enum `MERGED` | — | — |
| AC09 | `src/modules/catalog/services/catalog.service.ts`, `src/modules/catalog/data/prisma-purchasable-variant.repository.spec.ts`, `src/modules/cart/services/cart.service.ts`, `src/modules/cart/services/cart.service.spec.ts` | `assertVariantSellable(variantId)` dùng `findPurchasable` (Biến thể `ACTIVE`, Sản phẩm `ACTIVE`, Hàng có sẵn bật, có cân nặng), không có thì 404; `addItem` gọi nó trước khi thêm | — | 404 như Biến thể `ARCHIVED` |
| AC10 | `src/modules/cart/storefront/controllers/cart.controller.ts` | `ParseUUIDPipe` cho `itemId` | — | 400 |
| AC02 | `src/modules/checkout/storefront/controllers/checkout.controller.ts`; xoá `src/modules/checkout/storefront/guards/optional-customer-auth.guard.ts`; `src/modules/checkout/checkout.module.ts`, `src/common/swagger/api-tags.ts`, `src/modules/administration/compliance/models/consent.model.ts`, `src/modules/administration/compliance/services/consent.service.ts`, `src/modules/administration/services/administration.service.ts`, `prisma/schema/compliance.prisma` | `@AuthorizeAccountType('CUSTOMER')`; `userId: string` bắt buộc; Q3: bỏ `CHECKOUT` khỏi enum (migration dừng nếu còn dòng) | — | 401/403 |
| AC07 | `test/storefront/checkout/checkout.e2e-spec.ts`, `src/modules/checkout/services/checkout.spec.ts`, `test/system/checkout-race.e2e-spec.ts`, `test/system/contract-operation-recorder.e2e-spec.ts`, `test/admin/inventory/inventory.e2e-spec.ts` | Mọi case dùng token Khách hàng; thêm 401 không token, Tài khoản Vô hiệu hoá bị từ chối | — | — |
| AC05 | `docs/canonical/architecture/03-api.md`, `docs/canonical/architecture/05-auth-security.md`, `docs/canonical/architecture/11-database.md`, `docs/canonical/architecture/modules/cart.md`, `docs/canonical/architecture/modules/ordering.md`, `docs/canonical/architecture/modules/auth.md`, `docs/canonical/architecture/modules/administration.md`, `docs/canonical/architecture/modules/catalog.md`, `docs/canonical/conventions/error-logging-conventions.md` | Bỏ ghi chú "Ticket 105 sẽ gỡ", `session_id`, kênh `CHECKOUT`, guard tuỳ chọn | — | — |
| AC06 | `docs/canonical/testing/traceability.md` | Cột Test BR-CRT-01, BR-ORD-12 → `PASS` ở commit đóng Ticket; ghi chú US-509/CMP-03, CMP-05.9 | — | — |
| AC08 | `docs/canonical/adr/0027-customer-account-required-to-buy.md`, `docs/canonical/adr/README.md` | `implementation: done`; Trạng thái triển khai | — | — |
| AC11 | `docs/openapi/openapi.json` | `openapi:write` | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `src/common/swagger/api-tags.ts` | Ticket nêu sửa tag | Tag khác giữ nguyên | controller dùng tag |
| `prisma/schema/*.prisma` + migration | AC03, AC04 đổi bảng `carts`, `checkout_quotes`, enum | `orders.user_id`, `voucher_usages.user_id` giữ nullable | Prisma client (`src/generated`, sinh lại) |

## 2. Tests per AC

Test design: `.delivery/105-remove-guest-checkout/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `test/storefront/cart/cart.e2e-spec.ts`: TC-CART-001 `GET /cart`, `POST /cart/items`, `POST /cart/merge` trả 404; TC-CART-002 `/cart/me*` không token trả 401; TC-CART-003 token Quản lý shop trả 403 | — | — | — |
| AC04 | `test/storefront/cart/cart.e2e-spec.ts`: TC-CART-004 response giỏ không có `sessionId`, `expiresAt` | — | — | — |
| AC09 | `src/modules/catalog/data/prisma-purchasable-variant.repository.spec.ts`: TC-CART-005 bảng quyết định Biến thể/Sản phẩm/Hàng có sẵn/cân nặng; `src/modules/cart/services/cart.service.spec.ts`: TC-CART-010 `addItem` không bán được → 404, không ghi giỏ; `test/storefront/cart/cart.e2e-spec.ts`: TC-CART-006 Sản phẩm `DRAFT` 404, TC-CART-007 Hàng có sẵn tắt 404, giỏ không đổi | — | — | — |
| AC10 | `test/storefront/cart/cart.e2e-spec.ts`: TC-CART-008 PATCH, DELETE `/cart/me/items/not-a-uuid` trả 400 | — | — | — |
| AC02 | `test/storefront/checkout/checkout.e2e-spec.ts`: TC-CHK-001 quote không token 401; TC-CHK-002 đặt COD không token 401; TC-CHK-003 token Quản lý shop 403 | — | — | — |
| AC03 | `src/modules/checkout/services/checkout.spec.ts`: TC-CHK-004 đơn và lượt Voucher mang `userId` người đặt; `test/storefront/checkout/checkout.e2e-spec.ts`: TC-CHK-005 dòng `orders`, `voucher_usages` có `user_id`; `test/storefront/cart/cart.e2e-spec.ts`: TC-CART-009 chèn giỏ `user_id` null bị DB từ chối | — | — | — |
| AC07 | `test/storefront/checkout/checkout.e2e-spec.ts`: TC-CHK-006 Tài khoản Vô hiệu hoá không Tính thử, không đặt đơn (401) | — | — | — |
| AC05 | review Spec: không còn ghi chú "Ticket 105 sẽ gỡ" trong `docs/canonical/architecture/` | — | — | — |
| AC06 | `npm run conventions:check` xanh trên `traceability.md` đã cập nhật | — | — | — |
| AC08 | review Spec: ADR 0027 `implementation: done` | — | — | — |
| AC11 | `npm run openapi:write` không sinh diff; `npm run swagger:check` xanh; `git grep -n "X-Cart-Session\|cart/merge" docs/openapi` rỗng | — | — | — |

## 3. Test data (capability `real-api`)

Không áp dụng; e2e dùng `be_demo_test` và fixture có sẵn.

## 4. Shared-environment writes (approved at G1)

Không có.

## 5. External requests

Storefront bắt đăng nhập, phát hành cùng đợt (Q6): report §3, PR body.

## 6. Test → evidence map

`evidence-map.json`: spec → AC; step swagger → AC11, conventions → AC05–06, typecheck → AC08.
