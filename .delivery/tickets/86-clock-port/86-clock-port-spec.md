# 86-clock-port: Đưa Clock port vào cho luật dựa trên thời gian — Spec

|  |  |
| --- | --- |
| Ticket | [86-clock-port](../../../docs/supporting/plan/tasks/done/86-clock-port.md) |
| Linked docs | ADR 0016 (`d4e41ccef296`) |
| API contract | — |
| External status | — |

## 1. What the ticket does

Code nghiệp vụ trong `src/modules` đọc giờ hiện tại qua port `Clock` thay vì gọi thẳng `new Date()`/`Date.now()` (ADR 0016). Production dùng giờ hệ thống; unit test dùng fake clock đặt và tua được, nên kiểm được ranh giới TTL quote 15 phút và hạn link thanh toán (phút 7, phút 10) mà không cần fake timer. Không đổi API hay hành vi.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Port `Clock` (`now(): Date`), adapter hệ thống và một fake clock cho test | local | — | `src/infrastructure/clock/`: port, `SystemClock`, `ClockModule` global, `testing/fake-clock.ts` | infrastructure | — |
| AC02 | Chuyển các chỗ dùng thời gian cho luật nghiệp vụ trong `application/` và `domain/` sang `Clock` | local | — | mọi `services/` và `models/` của `src/modules` thôi đọc giờ hệ thống; service nhận `Clock`, models nhận `now` làm tham số | auth, catalog, checkout, inventory, payment, voucher | — |
| AC03 | Test ranh giới cho TTL quote và hạn link thanh toán dùng fake clock; không thêm test TTL Giỏ hàng | local | — | unit test checkout quote/đặt đơn COD và `PaymentService` ở đúng mốc, trước và sau 1 ms | checkout, payment | — |
| AC04 | Đặt ADR 0016 sang `implementation: done`; sửa `testing/strategy.md` | local | — | ADR 0016 + bảng ADR, `testing/strategy.md`, quy ước kiến trúc module (port dùng chung) | docs | — |
| AC05 | (G2, Q9) Unit test mốc thời gian qua `FakeClock` cho BR-PRC-03, BR-VCH-04, BR-AUTH-02, BR-AUTH-04, BR-AUTH-05 | local | — | test ranh giới 1 ms trước, đúng mốc, sau mốc; tên test mang mã dòng | catalog, voucher, auth | — |
| AC06 | (G2, Q10) API test các luật trên, mốc qua `Clock` | local | — | `createTestApp({ clock })`; hết hạn link, phiên, Voucher qua HTTP; bảng quyết định Voucher ở quote | auth, checkout | — |
| AC07 | (G2, Q9) 5 dòng P0 của Task 86 sang `PASS` | local | — | `testing/traceability.md` theo Ghi PASS; ADR 0016, `strategy.md` ghi đã có tua giờ qua `Clock` | docs | — |

To code: AC01–AC07. External: none.

## 3. API

Không có API mới hoặc đổi. Không có lỗi mới.

## 4. Screens / modules

- `src/infrastructure/clock/`: `Clock` (abstract class, DI token như `TransactionRunner`), `SystemClock`, `ClockModule` (`@Global`, import trong `AppModule`), `FakeClock` (`set`, `advance`).
- Service đổi constructor: auth (`AccountLifecycleService`, `EmailLinkService`, `SetPasswordService`, `GoogleLoginService`, `SessionService`, `TokenService`), catalog (`CategoryTranslationService`, `AdminSalePriceService`, `AdminProductVariantService`, `AdminProductService`, `ProductService`, `StorefrontProductListService`, `CatalogService`), checkout (`CheckoutQuoteService`, `PlaceCodOrderService`), inventory (`AdminInventoryService`), payment (`PaymentService`), voucher (`AdminVoucherService`, `VoucherService`).
- `checkout/models/checkout-input.ts` `newOrderNumber(now)`: bỏ mặc định `new Date()`; adapter sinh Mã đơn lấy giờ từ `Clock`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Ticket ghi `src/shared`, thư mục không có | `src/shared/` / `src/infrastructure/clock/` | `src/infrastructure/clock/clock.port.ts`, như các port dùng chung | `src/infrastructure/clock/` | default: quy ước module-architecture (port dùng chung ở `src/infrastructure/`) | no |
| Q2 | AC02 | Phạm vi: thư mục nào phải chuyển | chỉ luật / mọi `services/`+`models/` / cả `data/` | mọi lần đọc giờ trong `services/`, `models/`; `data/` và `src/infrastructure` giữ nguyên | mọi `services/` và `models/` | default: AC02 (application/domain = services/models, ADR 0024); timestamp không bắt buộc | no |
| Q3 | AC02 | Adapter sinh Mã đơn gọi `newOrderNumber()` không tham số | giữ mặc định / adapter nhận `Clock` | adapter nhận `Clock`, models không đọc giờ hệ thống | adapter nhận `Clock` | default: models/ thuần (Luật 1 boundaries) | no |
| Q4 | AC02 | `PaymentService` nhận `now` làm tham số mặc định | giữ tham số / đọc `Clock` | bỏ tham số `now`, đọc `Clock`; chưa có caller ngoài spec | đọc `Clock` | default: ADR 0016 (nêu `PaymentService` là chỗ cần chuyển) | no |
| Q5 | AC02 | `options.now`/`options.at` của Voucher, Catalog | bỏ / giữ, mặc định `Clock` | giữ để một phép tính dùng một mốc; mặc định `clock.now()` | giữ, mặc định `Clock` | default: hành vi đã ship giữ nguyên | no |
| Q6 | AC01 | Cơ chế tua giờ cho E2E full-stack | endpoint test / không làm | không làm: không AC nào cần; E2E thay provider `Clock` khi cần | không làm | default: scope = ACs (ADR 0016 cho phép, không bắt buộc) | no |
| Q7 | — | Delivery target | review / commit / push / pr | `pr`, như các ticket trước | `pr` | default: full delivery → pr | no |
| Q8 | — | Tên branch: loại `refactor` không có trong `git.branchPattern` | `chore/` / `feature/` | `chore/86-clock-port`, commit type `refactor` | `chore/86-clock-port` | default: git-flow (feature/fix/chore/docs) | no |
| Q9 | AC05–AC07 | 5 dòng P0 chỉ gắn Task 86 (BR-PRC-03, BR-VCH-04, BR-AUTH-02/04/05) còn Not assessed | tách Ticket / mở rộng 86 / giao một phần | mở rộng 86: test U và A qua `Clock`, đổi 5 dòng sang PASS | mở rộng 86 | user, 2026-12-23 (G2) | no |
| Q10 | AC06 | Tua giờ cho API test (đảo Q6) | endpoint test / override provider `Clock` | `createTestApp({ clock })` thay `Clock` bằng `FakeClock`; chỉ luật đọc `Clock` | override `Clock` | default: ADR 0016 (E2E thay provider `Clock`) | no |
| Q11 | AC05 | Refresh token hết hạn khi `expiresAt < now`, link email khi `expiresAt <= now` | thống nhất / giữ | giữ hành vi; test kiểm 1 ms trước và 1 ms sau mốc, ghi rủi ro | giữ | default: AC không đổi hành vi | no |

New glossary terms: none.

## 7. Source change history

Only when a source changed after phase 1 (respec). Section 2 is always the latest.

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
