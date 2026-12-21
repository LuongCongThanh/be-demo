# 55-checkout-transaction-hardening: Plan

Spec: [55-checkout-transaction-hardening-spec.md](55-checkout-transaction-hardening-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC04 | `prisma-sale-price.repository.ts`, `sale-price.repository.ts` | — | TC-LOCK-001..002 | — |
| S2 | AC05, AC06, AC07, AC08 | `cart.service.ts`, `cart.repository.ts`, `prisma-cart.repository.ts`, `cart.module.ts`, `checkout.module.ts`, `place-cod-order.service.ts`, docs | `cart.service.spec.ts`, `checkout.spec.ts` | TC-CHK-007, TC-CHK-009, TC-CHK-010 | — |
| S3 | AC09, AC10, AC11, AC12 | `order-number.port.ts`, `random-order-number.generator.ts`, `order.repository.ts`, `prisma-order.repository.ts`, `place-cod-order.service.ts`, `checkout.module.ts`, `create-test-app.ts`, `04-data-flows.md` | `checkout.spec.ts`, `random-order-number.generator.spec.ts` | TC-ORDNO-004..005 | S2 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/pricing/data/prisma-sale-price.repository.ts`, `src/modules/catalog/pricing/services/contracts/sale-price.repository.ts` | `... ORDER BY id FOR UPDATE`; doc comment nêu thứ tự | — | — |
| AC02 | — (report) | Rà `FOR UPDATE` trên `product_variants`, `inventory_levels`; chỉ `lockVariants` thiếu thứ tự | — | — |
| AC03 | `test/system/sale-price-lock-order.e2e-spec.ts` (new) | Spec system app thật | — | — |
| AC04 | — | Không đổi DTO/route | — | — |
| AC05 | `test/storefront/checkout/checkout.e2e-spec.ts` | Case đọc lại giỏ sau đặt đơn | — | — |
| AC06 | `src/modules/cart/services/cart.service.ts`, `src/modules/cart/services/contracts/cart.repository.ts`, `src/modules/cart/data/prisma-cart.repository.ts`, `src/modules/cart/cart.module.ts`, `src/modules/checkout/checkout.module.ts`, `src/modules/checkout/services/place-cod-order.service.ts`, `docs/supporting/plan/tasks/done/55-checkout-transaction-hardening.md` (Kết quả) | `CartService.checkOutOrderedItems(userId, items)` (Q1 mới, thay `checkOutActiveCart`) (class công khai duy nhất, luật lint 5): tìm giỏ `ACTIVE`, `lockCarts`, đọc lại, `markCheckedOut`; không có/đã đóng → bỏ qua. `CartModule` export `CartService`; checkout import `CartModule`, gọi sau `idempotency.start`, trước khoá Tính thử | — | Không có giỏ → đặt đơn như cũ |
| AC07 | `test/system/checkout-race.e2e-spec.ts` | Case song song sửa giỏ + đặt đơn | — | Sửa giỏ thua khoá → `404 Cart not found` (có sẵn) |
| AC08 | `docs/canonical/adr/0009-cart-row-lock-over-optimistic-version.md`, `docs/canonical/architecture/04-data-flows.md`, `docs/canonical/architecture/modules/ordering.md`, `docs/canonical/architecture/modules/cart.md`, `docs/canonical/architecture/01-system.md`, `docs/canonical/conventions/module-architecture-conventions.md`, `.claude/rules/module-architecture.md` | `implementation: done`; bỏ ghi chú "chưa khoá giỏ"; cart export `CartService`; chiều gọi thêm `checkout → cart` | — | — |
| AC09 | `src/modules/checkout/services/contracts/order-number.port.ts` (new), `src/modules/checkout/data/random-order-number.generator.ts` (new), `src/modules/checkout/models/checkout.model.ts`, `src/modules/checkout/models/checkout-input.ts`, `src/modules/checkout/services/contracts/order.repository.ts`, `src/modules/checkout/data/prisma-order.repository.ts`, `src/modules/checkout/services/place-cod-order.service.ts`, `src/modules/checkout/checkout.module.ts` | Port `OrderNumberGenerator.next()` (mặc định `newOrderNumber`); `create` trả `{ kind: 'created', order }` hoặc `{ kind: 'duplicate-order-number' }` (savepoint, Q2); `MAX_ORDER_NUMBER_ATTEMPTS = 3`, hết lượt → `Error` (filter log, Q6) | — | Hết lượt → 500 |
| AC10 | `test/system/checkout-order-number.e2e-spec.ts` (new), `test/support/create-test-app.ts` | Option `orderNumberGenerator` override provider | — | — |
| AC11 | `docs/canonical/architecture/04-data-flows.md` | §7: "tối đa 3 lần", bỏ "Hiện tại chưa thử lại" | — | — |
| AC12 | `src/modules/checkout/checkout.module.ts`, `docs/canonical/architecture/12-configuration.md` | Xoá import `PaymentModule`; sửa ghi chú cấu hình thanh toán | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `test/support/create-test-app.ts` | Spec cần thay bộ sinh Mã đơn trong app thật | Không truyền option → provider thật | mọi `*.e2e-spec.ts` |

## 2. Tests per AC

Test design: `.delivery/55-checkout-transaction-hardening/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `test/system/sale-price-lock-order.e2e-spec.ts`: TC-LOCK-001 `lockVariants([cao, thấp])` chờ id thấp đang bị giữ mà chưa giữ id cao (`NOWAIT` id cao thành công) | — | — | — |
| AC02 | review: report liệt kê chỗ đã rà; TC-LOCK-001 cho chỗ duy nhất phải sửa | — | — | — |
| AC03 | `test/system/sale-price-lock-order.e2e-spec.ts`: TC-LOCK-002 nhiều vòng tạo Giá KM cho [cao, thấp] song song đặt đơn chứa hai Biến thể theo thứ tự ngược; không 5xx, không deadlock | — | — | — |
| AC04 | `npm run openapi:write` không diff; test API checkout, sale price hiện có xanh | — | — | — |
| AC05 | `test/storefront/checkout/checkout.e2e-spec.ts`: TC-CHK-007 thêm giỏ, Tính thử, đặt COD; `GET /cart/me` trả giỏ khác, rỗng; giỏ cũ `CHECKED_OUT`; TC-CHK-010 giỏ có thêm dòng khác: chỉ trừ số lượng đã đặt, giỏ giữ `ACTIVE` | — | — | — |
| AC06 | `src/modules/cart/services/cart.service.spec.ts`: TC-CART-011 giỏ chỉ có dòng đã đặt → xoá dòng, `CHECKED_OUT`; TC-CART-012 không có giỏ → không ghi; TC-CART-013 giỏ đã đóng khi chờ khoá → không ghi; TC-CART-014 dòng khác ở lại, số lượng lớn hơn bị trừ, giỏ vẫn `ACTIVE`. `src/modules/checkout/services/checkout.spec.ts`: TC-CHK-008 bỏ dòng khỏi giỏ sau khoá Tính thử, trước khi ghi đơn | — | — | — |
| AC07 | `test/system/checkout-race.e2e-spec.ts`: TC-CHK-009 thêm dòng giỏ và đặt đơn cùng lúc: dòng đơn = dòng Tính thử; chỉ dòng Tính thử rời giỏ, dòng vừa thêm ở lại khi sửa giỏ trả 201; 404 thì giỏ `CHECKED_OUT` | — | — | — |
| AC08 | review Spec: ADR 0009 `implementation: done`, không còn ghi chú "chưa khoá giỏ" | — | — | — |
| AC09 | `src/modules/checkout/services/checkout.spec.ts`: TC-ORDNO-001 trùng một lần → bộ sinh gọi hai lần, trả đơn thứ hai; TC-ORDNO-002 trùng ba lần → lỗi, không trừ tồn, không ghi Voucher, không lưu idempotency; TC-ORDNO-003 trùng `quote_id` → 409, không thử lại; `random-order-number.generator.spec.ts`: TC-ORDNO-006 bộ sinh mặc định cho `FS<YYMM>-` + 6 ký tự ngẫu nhiên, không tuần tự (dòng traceability BR-ORD-03, thêm khi đóng Ticket) | — | — | — |
| AC10 | `test/system/checkout-order-number.e2e-spec.ts`: TC-ORDNO-004 Mã đơn đầu trùng đơn có sẵn → 201 Mã khác; Order, `voucher_usages`, `awaiting_dispatch_items`, `idempotency_keys` mỗi thứ một; TC-ORDNO-005 trùng 3 lần → 500, không Order, Hàng chờ xuất, lượt Voucher, Tồn kho đổi | — | — | — |
| AC11 | review Spec: §7 ghi 3 lần, không còn "chưa thử lại" | — | — | — |
| AC12 | `grep -rn PaymentModule src/modules/checkout` rỗng; e2e khởi động app với `.env.test` không có biến VNPay/MoMo | — | — | — |

## 3. Test data (capability `real-api`)

—

## 4. Shared-environment writes (approved at G1)

— (chỉ DB test local `*_test`).

## 5. External requests

—

## 6. Test → evidence map

`.delivery/55-checkout-transaction-hardening/evidence-map.json`: mỗi AC có ít nhất một test hoặc bước gate (`step:script:swagger` AC04, `step:script:conventions` AC08, AC11, `step:e2e` AC12).
