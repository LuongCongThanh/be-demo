# 86-clock-port: Plan

Spec: [86-clock-port-spec.md](86-clock-port-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03 | `src/infrastructure/clock/*`, `src/app.module.ts`, payment, checkout | `src/infrastructure/clock/clock.spec.ts`, `checkout.spec.ts`, `payment.service.spec.ts` | — | — |
| S2 | AC02 | auth, catalog, inventory, voucher services; `scripts/check-conventions.ts` | `scripts/check-conventions.spec.ts` + spec của service đổi | `test/{admin,shared}/catalog/categories.e2e-spec.ts` | S1 |
| S3 | AC04 | ADR 0016, `testing/strategy.md`, `testing/traceability.md`, quy ước kiến trúc module | — | — | S2 |
| S4 (G2) | AC05, AC06, AC07 | `test/support/create-test-app.ts`, spec voucher/auth/pricing, `testing/traceability.md` | spec pricing, voucher, set-password, session, token | `auth-time-limits`, `checkout-voucher` (mới); `auth-{set-password,forgot-password,register}` đổi tên | S3 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | new `src/infrastructure/clock/clock.port.ts`, `src/infrastructure/clock/system-clock.ts`, `src/infrastructure/clock/clock.module.ts`, `src/infrastructure/clock/testing/fake-clock.ts`; `src/app.module.ts` | `abstract class Clock { now(): Date }`; `SystemClock`; `ClockModule` `@Global` bind `Clock` → `SystemClock`; `FakeClock(start?)` với `set`, `advance`, `now()` trả bản sao | — | — |
| AC02 | `src/modules/payment/services/payment.service.ts`; `src/modules/checkout/services/checkout-quote.service.ts`, `src/modules/checkout/services/place-cod-order.service.ts`, `src/modules/checkout/models/checkout-input.ts`, `src/modules/checkout/data/random-order-number.generator.ts` (+ `random-order-number.generator.spec.ts`, `test/system/checkout-order-number.e2e-spec.ts` gọi `newOrderNumber`) | service nhận `Clock`; `PaymentService` bỏ tham số `now`; `newOrderNumber(now)` bắt buộc, adapter lấy giờ từ `Clock` | — | — |
| AC02 | auth: `src/modules/auth/services/account/account-lifecycle.service.ts`, `src/modules/auth/services/email-link/email-link.service.ts`, `src/modules/auth/services/email-link/set-password.service.ts`, `src/modules/auth/services/login/google-login.service.ts`, `src/modules/auth/services/login/session.service.ts`, `src/modules/auth/services/token.service.ts`, `src/modules/auth/services/password/change-password.service.spec.ts` (dựng `TokenService`) | `new Date()`/`Date.now()` → `this.clock.now()` | — | — |
| AC02 | catalog: `src/modules/catalog/category/services/category-translation.service.ts`, `src/modules/catalog/pricing/services/admin-sale-price.service.ts`, `src/modules/catalog/product/services/admin-product-variant.service.ts`, `src/modules/catalog/product/services/admin-product.service.ts`, `src/modules/catalog/product/services/product.service.ts`, `src/modules/catalog/product/services/storefront-product-list.service.ts`, `src/modules/catalog/services/catalog.service.ts`, `src/modules/catalog/product/testing/product-test-services.ts` | như trên; `options.at` giữ, mặc định `clock.now()` | — | — |
| AC02 | `src/modules/inventory/services/admin-inventory.service.ts`; `src/modules/voucher/services/admin-voucher.service.ts`, `src/modules/voucher/services/voucher.service.ts` | như trên; `options.now` giữ, mặc định `clock.now()` | — | — |
| AC02 | `scripts/check-conventions.ts` | R18: cấm `new Date()` không đối số và `Date.now()` trong `src/modules/**/{services,models}/**` (trừ spec, bỏ comment), báo `file:line` | — | — |
| AC05 | new `src/modules/catalog/pricing/models/sale-price-status.spec.ts`; `src/modules/voucher/services/voucher.service.spec.ts`, `src/modules/auth/services/email-link/set-password.service.spec.ts`, `src/modules/auth/services/email-link/email-link.service.spec.ts`, `src/modules/auth/services/login/session.service.spec.ts`, `src/modules/auth/services/token.service.spec.ts` | chỉ test: mốc qua `FakeClock`, tên mang mã BR | — | — |
| AC06 | `test/support/create-test-app.ts`; new `test/shared/auth/auth-time-limits.e2e-spec.ts`, `test/storefront/checkout/checkout-voucher.e2e-spec.ts`; `test/shared/auth/auth-{set-password,forgot-password,register}.e2e-spec.ts` | tùy chọn `clock` thay provider `Clock`; test mới; tên test có sẵn thêm mã BR | — | — |
| AC07 | `docs/canonical/testing/traceability.md`, `docs/canonical/testing/strategy.md`, `docs/canonical/adr/0016-clock-port-for-time-based-rules.md` | 5 dòng sang `PASS`; ghi đã có tua giờ qua `Clock` cho API test | — | — |
| AC04 | `docs/canonical/adr/0016-clock-port-for-time-based-rules.md`, `docs/canonical/adr/README.md`, `docs/canonical/testing/strategy.md`, `docs/canonical/testing/traceability.md`, `docs/canonical/conventions/module-architecture-conventions.md`, `.claude/rules/module-architecture.md` | `implementation: done` + trạng thái triển khai; bỏ ghi chú "chưa triển khai" của Clock (giữ phần tua giờ API test chưa có); thêm `Clock` vào port dùng chung và R18 | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `src/app.module.ts` | port dùng toàn app, như `PrismaModule` | thêm import `ClockModule`, không đổi gì khác | mọi module |
| `scripts/check-conventions.ts` | R18 là luật toàn repo (ADR 0016) | R1–R17 giữ nguyên | `npm run conventions:check`, CI |

## 2. Tests per AC

Test design: `.delivery/86-clock-port/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/infrastructure/clock/clock.spec.ts`: TC-CLOCK-001 `SystemClock` trả giờ hệ thống; TC-CLOCK-002 `FakeClock` đặt, tua, trả bản sao | — | — | — |
| AC02 | `scripts/check-conventions.spec.ts`: TC-CLOCK-003 R18 báo `new Date()`/`Date.now()` trong services/models kèm file:line; TC-CLOCK-004 bỏ qua spec, `data/`, infrastructure, `new Date(value)`, comment; TC-CLOCK-005 repo thật không vi phạm R18. Spec hiện có của mọi service đổi chạy với `FakeClock`; `step:typecheck`; API test `test/admin/catalog/categories.e2e-spec.ts`, `test/shared/catalog/categories.e2e-spec.ts` (dựng `CategoryTranslationService`) | — | — | — |
| AC03 | `src/modules/checkout/services/checkout.spec.ts`: TC-CLOCK-006 quote hết hạn đúng 15 phút theo `Clock`; đặt đơn được ở 1 ms trước, bị từ chối đúng mốc và sau mốc. `src/modules/payment/services/payment.service.spec.ts`: TC-CLOCK-007 lần thử được ở 6:59.999, bị từ chối ở 7:00; TC-CLOCK-008 link được ở 1 ms trước phút 10, bị từ chối đúng phút 10 | — | — | — |
| AC04 | `npm run format:check` và `npm run conventions:check` (traceability) trên tài liệu đổi | — | — | — |
| AC05 | `sale-price-status.spec.ts`: TC-CLOCK-009 BR-PRC-03 trước/đúng/sau mốc bắt đầu, kết thúc; `voucher.service.spec.ts`: TC-CLOCK-010 BR-VCH-04 bảng quyết định; `set-password.service.spec.ts`: TC-CLOCK-011 BR-AUTH-02/04 link 1 ms trước hạn được, đúng hạn bị từ chối; `session.service.spec.ts`, `token.service.spec.ts`: TC-CLOCK-012 BR-AUTH-05 hạn 7 ngày, mọi loại Tài khoản | — | — | — |
| AC06 | `auth-time-limits.e2e-spec.ts` (service-contract): TC-CLOCK-013 BR-AUTH-02/04 hạn link qua HTTP; TC-CLOCK-014 BR-AUTH-05 phiên 7 ngày không dùng, mọi loại Tài khoản; `checkout-voucher.e2e-spec.ts`: TC-CLOCK-015 BR-VCH-04 bảng quyết định ở quote, mốc hết hạn qua `Clock`; test có sẵn đổi tên | — | — | — |
| AC07 | `npm run conventions:check` (ô PASS dẫn tới test mang mã) | — | — | — |

## 3. Test data (capability `real-api`)

Off.

## 4. Shared-environment writes (approved at G1)

None.

## 5. External requests

None.

## 6. Test → evidence map

`.delivery/86-clock-port/evidence-map.json`: TC-CLOCK-001..002 → AC01, TC-CLOCK-003..005 → AC02, TC-CLOCK-006..008 → AC03, `step:typecheck` → AC02, `step:script:format` + `step:script:conventions` → AC04; TC-CLOCK-009..012 → AC05, TC-CLOCK-013..015 → AC06, `step:script:conventions` cũng chứng minh AC07.
