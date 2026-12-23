# 86-clock-port: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [86-clock-port](../../../docs/supporting/plan/tasks/done/86-clock-port.md) — Đưa Clock port vào cho luật dựa trên thời gian |
| Code | `chore/86-clock-port` — commits: `git log --oneline --grep "(86)"` |
| Date | 2026-12-23 |
| Mode | full (slices S1–S3; S4 thêm ở G2) |
| Results | unit 932/932 + 237/237 (chạy lại sau S4) · e2e 102/102 · real API — |

## 1. Summary

Cả 4 AC đạt. Port `Clock` nằm ở `src/infrastructure/clock/`, cùng `SystemClock` (đăng ký global qua `ClockModule`) và `FakeClock` cho test. 16 service của auth, catalog, checkout, inventory, payment, voucher nhận `Clock` qua DI; `newOrderNumber` nhận `now` bắt buộc. Luật R18 mới của `npm run conventions:check` chặn `new Date()`/`Date.now()` trong `services/` và `models/`, nên Ticket sau (29-02, 29-03) không thể quay lại đọc giờ hệ thống. Test ranh giới TTL quote 15 phút, phút 7 và phút 10 của thanh toán dùng `FakeClock` thay cho `vi.useFakeTimers()`. Không đổi API hay hành vi. Ở G2, người dùng mở rộng Ticket (Q9): S4 thêm test U và A qua `Clock` cho 5 dòng P0 chỉ gắn Task 86 (BR-PRC-03, BR-VCH-04, BR-AUTH-02, BR-AUTH-04, BR-AUTH-05) và đổi chúng sang `PASS`; API test tua giờ bằng `createTestApp({ clock })` (Q10).

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Port `Clock`, adapter hệ thống, fake clock | `src/infrastructure/clock/clock.spec.ts`: TC-CLOCK-001, 002 | — | ✅ | `evidence/86-clock-port/e2e/AC01/` |
| AC02 | Luật thời gian trong services/models đi qua `Clock` | `scripts/check-conventions.spec.ts`: TC-CLOCK-003..005; `step:typecheck`; spec của 16 service; API test categories, order number | fixture thư mục tạm; DB `be_demo_test` | ✅ | `evidence/86-clock-port/e2e/AC02/`, `logs/` |
| AC03 | Test ranh giới TTL quote và hạn link thanh toán bằng fake clock | `checkout.spec.ts`: TC-CLOCK-006; `payment.service.spec.ts`: TC-CLOCK-007, 008 | — | ✅ | `evidence/86-clock-port/e2e/AC03/` |
| AC04 | ADR 0016 `implementation: done`, sửa `testing/strategy.md` | `step:script:format` | — | ✅ | `evidence/86-clock-port/logs/` |
| AC05 | Unit test mốc qua `FakeClock` cho 5 luật | TC-CLOCK-009 `sale-price-status.spec.ts`; 010 `voucher.service.spec.ts`; 011 `set-password.service.spec.ts`; 012 `session.service.spec.ts`, `token.service.spec.ts` | — | ✅ | `evidence/86-clock-port/e2e/AC05/` |
| AC06 | API test các luật, mốc qua `Clock` | TC-CLOCK-013, 014 `test/shared/auth/auth-time-limits.e2e-spec.ts`; 015 `test/storefront/checkout/checkout-voucher.e2e-spec.ts` | DB `be_demo_test` | ✅ | `evidence/86-clock-port/e2e/AC06/` |
| AC07 | 5 dòng P0 sang `PASS` | `step:script:conventions` (`Traceability PASS cells checked.`) | — | ✅ | `evidence/86-clock-port/logs/` |

Evidence index: `evidence/86-clock-port/INDEX.md`. Look first: `scripts/check-conventions.ts` (`checkClockUsage`, R18) và TC-CLOCK-006..008.

### Verification

Gate: `.delivery/86-clock-port/logs/gate/verify/summary.md`, `.delivery/86-clock-port/verification.json`. Mọi bước bắt buộc GREEN; `script:tooling-tests` chạy vì `scripts/` đổi. `script:e2e-contract-report` không áp dụng: không đổi controller hay DTO. S4 chạy lại unit 237/237 (clock, conventions, checkout, payment, pricing, voucher, auth services) và e2e 102/102 (8 spec). Test S4 ghi lại hành vi đã ship nên không có pha đỏ; thay vào đó mỗi phép so mốc (`isUsable`, refresh, `isApplicable` hạn và tối thiểu, `salePriceStatus`) bị đột biến lệch 1 ms và test bắt được cả 5. Unit 932/932 là lần chạy `src/modules`, `src/infrastructure` và `scripts/check-conventions.spec.ts`. Assertion: TC-CLOCK-002 so `toISOString()` sau `advance`/`set`; TC-CLOCK-003 `toEqual` danh sách `R18 … file:line`; TC-CLOCK-005 `toEqual([])` trên repo thật; TC-CLOCK-006 `rejects.toThrow('Checkout quote expired; …')` ở 12:15:00.000 và 12:15:00.001, `resolves` ở 12:14:59.999; TC-CLOCK-007 `resolves` ở 10:06:59.999, `ConflictError` sau `advance(1)`; TC-CLOCK-008 `resolves` ở 10:09:59.999, `'Payment link has expired'` ở 10:10.

## 3. External requests

Không có.

## 4. Code review

Mode `main`: main session tự review hai lượt tách biệt (Standards lưu trước, rồi Spec), không dùng worker. Hai lượt chung ngữ cảnh đã viết code, nên độc lập kém hơn worker mới. Báo cáo: `.delivery/86-clock-port/logs/review-standards.md`, `review-spec.md`. Không phát hiện nào đổi code, nên không có vòng sửa. Delta S4 (G2) review lại ở mode `main`: `logs/review-r2.md`.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | LOW | `scripts/check-conventions.ts` (`SYSTEM_TIME_READ`) | R18 không bắt `new Date` không ngoặc hay `Date` gán sang biến khác | ADR 0016 | reported (review bắt) |
| S2 | smell | `test/admin/catalog/categories.e2e-spec.ts` | Worker dựng với `new SystemClock()` thay vì `app.get(Clock)` | — | reported |
| S4 | LOW | `sale-price-status.spec.ts` | Bản đầu import `FakeClock` vào spec `models/` | Luật 1 | fixed (truyền `Date`) |
| S3 | LOW | `src/modules/auth/services/login/session.service.spec.ts:274` | Token hết hạn 1 giây trước so với `FakeClock` đứng yên từ lúc dựng harness | testing/strategy.md | reported (harness dựng trong cùng test) |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P2 | missing | `traceability.md` BR-PRC-03 | Giá storefront do SQL, unit chỉ kiểm model | BR-PRC-03 | fixed: thêm `sale-prices.e2e-spec.ts` |
| P3 | missing | BR-AUTH-02 | Lời mời dùng một lần chưa có API test riêng; cùng `isUsable` | BR-AUTH-02 | reported |
| P1 | possibly wrong | ADR 0016, `testing/traceability.md` | Link tới file Ticket phải khớp vị trí sau khi chuyển sang `done/` | AC04 | fixed ở bước chuyển Ticket |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | `clock.spec.ts` TC-CLOCK-001, 002 | yes | so `toISOString()` sau `advance`/`set`; bản sao không bị sửa |
| AC02 | TC-CLOCK-003..005; typecheck | yes | TC-CLOCK-005 chạy R18 trên repo thật |
| AC03 | TC-CLOCK-006, 007, 008 | yes | 1 ms trước, đúng mốc (và sau mốc với quote) |
| AC04 | `step:script:format` | yes | tài liệu; nội dung kiểm bằng review |
| AC05 | TC-CLOCK-009..012 | yes | ±1 ms; đột biến bị bắt |
| AC06 | TC-CLOCK-013..015 | yes | status, body, DB |
| AC07 | `step:script:conventions` | yes | `@ f9f5173` |

### 4.4 Scope

`check-scope`: OK (planned 43, plumbing 31, shared 0). Bổ sung vào plan khi code: `random-order-number.generator.spec.ts`, `test/system/checkout-order-number.e2e-spec.ts` (gọi `newOrderNumber`), `change-password.service.spec.ts` (dựng `TokenService`), `testing/traceability.md` (ghi chú "qua `Clock`"). `src/app.module.ts` thêm `ClockModule`; `scripts/check-conventions.ts` thêm R18, R1–R17 giữ nguyên.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-23 | G2 (Q9): test U+A qua `Clock` cho 5 dòng P0, đổi sang PASS | S4 | TC-CLOCK-009..015 |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| R1 | `FakeClock` của app không tua `clock_timestamp()` trong SQL (Giữ hàng) và hạn JWT; các mốc đó vẫn dời timestamp trong DB | LOW | Ticket cần các mốc đó (29-03) |
| R3 | Ô PASS ghi SHA của commit trên branch `f9f5173`; squash merge đổi SHA trên `dev` (cùng cách các Ticket trước) | LOW | — |
| R4 | Refresh token hết hạn khi `expiresAt < now`, link email khi `expiresAt <= now` (lệch 1 ms, Q11); test kiểm ±1 ms | LOW | — |
| R2 | `data/` và `src/infrastructure/` vẫn đọc giờ hệ thống cho timestamp kỹ thuật (spec Q2); R18 không quét hai nơi này | LOW | — |

## 6. Data left on shared environments

Không có.

## 7. Re-run

```bash
npx vitest run src/infrastructure/clock scripts/check-conventions.spec.ts src/modules/checkout/services/checkout.spec.ts src/modules/payment/services/payment.service.spec.ts
npx vitest run src/modules/catalog/pricing/models/sale-price-status.spec.ts src/modules/voucher/services/voucher.service.spec.ts src/modules/auth/services
npx vitest run --config ./vitest.config.e2e.ts test/admin/catalog/categories.e2e-spec.ts test/shared/catalog/categories.e2e-spec.ts test/system/checkout-order-number.e2e-spec.ts test/shared/auth/auth-time-limits.e2e-spec.ts test/storefront/checkout/checkout-voucher.e2e-spec.ts test/shared/auth/auth-set-password.e2e-spec.ts test/shared/auth/auth-forgot-password.e2e-spec.ts test/shared/auth/auth-register.e2e-spec.ts
npm run conventions:check
```
