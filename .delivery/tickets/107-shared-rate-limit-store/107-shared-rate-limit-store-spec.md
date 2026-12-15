# 107-shared-rate-limit-store: Rate limit dùng store Redis chung cho mọi instance — Spec

|  |  |
| --- | --- |
| Ticket | [107](../../../docs/supporting/plan/tasks/todo/107-shared-rate-limit-store.md) |
| Linked docs | [Báo cáo Auth 2026-12-10](../../../docs/supporting/reports/module/2026-12-10-auth-module-report.md#rủi-ro-và-đề-xuất) rủi ro #1; [05-auth-security §7](../../../docs/canonical/architecture/05-auth-security.md#7-rate-limiting-webhook-secret-dữ-liệu-cá-nhân); [ADR 0008](../../../docs/canonical/adr/0008-redis-outage-degrades-not-unready.md) |
| API contract | `docs/openapi/openapi.json`: không đổi (429 đã khai cho mọi operation; 503 xem Q1) |
| External status | — |

## 1. What the ticket does

Bộ đếm rate limit đang nằm trong bộ nhớ từng process: `ThrottlerModule` (storage mặc định) và `EmailThrottlerGuard` (`Map`). Nhiều replica thì mỗi replica đếm riêng, khởi động lại thì mất đếm. Rate limit là lớp chống dò mật khẩu duy nhất (BR-AUTH-07), nên ticket chuyển cả hai bộ đếm sang Redis chung, chốt hành vi khi Redis lỗi và khoá đếm khi thiếu email. Health vẫn không phụ thuộc Redis (ADR 0008).

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Hai instance dùng chung một Redis chia chung một bộ đếm (có test) — cả `ThrottlerModule` lẫn `EmailThrottlerGuard` | local | — | Redis client + storage cho Throttler; `EmailThrottlerGuard` đếm trên Redis | `app.module.ts`, `auth/api/guards/` | — |
| AC02 | Hành vi khi Redis lỗi khớp quyết định và có test: fail-closed cho `login`, `google`, `set-password` | local | — | 503 theo Q1; app khởi động được khi Redis chết | throttler, guard | — |
| AC03 | Quyết định về khoá đếm sau NAT được ghi lại; đổi khoá thì có test | local | — | theo Q2 | `EmailThrottlerGuard` | — |
| AC04 | Health check không phụ thuộc Redis (giữ ADR 0008) | local | — | test `/health/ready` 200 khi Redis lỗi | health | — |
| AC05 | Biến môi trường cho Redis; tài liệu cấu hình và `05-auth-security.md` ghi store mới | local | — | `REDIS_URL` vào `env.validation`; sửa 12-configuration, 05, 03-api, ADR 0008 trạng thái, modules/auth.md | docs | — |

To code: AC01–AC05. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| Các route có rate limit riêng (Q1) | changed | Thêm `503` khi Redis không dùng được | AC02 |
| Còn lại | — | Giới hạn, khoá đếm và message 429 giữ nguyên | AC01 |

New errors to handle: `503 Service Unavailable` — "Rate limit store unavailable" (message chốt ở plan) — client thử lại sau.

## 4. Screens / modules

- `auth`: `EmailThrottlerGuard` (register, resend-activation, forgot-password); `@Throttle` riêng ở login, google, set-password, `PUT /me/password`, register, refresh.
- Hạ tầng: Redis client mới ở `src/infrastructure/`, storage cho `ThrottlerModule`.
- CI: e2e cần Redis thật (service container, đúng 08-operations §12).

## 5. Questions and decisions

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC02 | Ngoài login/google/set-password, route nào fail-closed khi Redis lỗi | a) route có `@Throttle` riêng hoặc `EmailThrottlerGuard` 503, mức chung fail-open + log warn; b) mọi route 503 trừ health/metrics; c) chỉ 3 route | a: giữ 04-data-flows §13 "thao tác nghiệp vụ vẫn chạy" | a: route có @Throttle riêng/EmailThrottlerGuard → 503; mức chung fail-open + warn | user, 2026-12-15 (G1) | ADR 0008 làm rõ |
| Q2 | AC03 | Khoá đếm của `EmailThrottlerGuard` khi body thiếu email | a) không đếm theo email, để ValidationPipe trả 400, mức IP chung vẫn chặn; b) giữ fallback IP, ghi chấp nhận giới hạn NAT | a: bỏ bộ đếm gộp mọi client sau NAT | a: thiếu email không đếm; ValidationPipe 400; mức IP chung vẫn áp | user, 2026-12-15 (G1) | no |
| Q3 | AC01 | Đổi giới hạn/khoá của login sang IP + email như 05 §7 | giữ nguyên / đổi | Giữ nguyên số và khoá hiện có; ticket chỉ đổi store | Giữ nguyên | default: shipped behaviour stands | no |
| Q4 | AC01 | App không bật `trust proxy`: sau LB mọi client chung IP proxy, store chung làm 5 login/phút áp cho cả hệ thống | a) ticket riêng trước khi lên nhiều replica; b) thêm `TRUST_PROXY` vào ticket này | a: ngoài AC; ghi rủi ro vào report và README kế hoạch | b: thêm TRUST_PROXY (số hop) vào 107, có test và docs | user, 2026-12-15 (G1) | no |
| Q5 | AC01 | Thư viện Redis client và storage Throttler | chốt ở plan (G1) | — | ioredis + storage Lua tự viết | user, 2026-12-15 (G1 duyệt plan) | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: full — plan ở `107-shared-rate-limit-store-plan.md`.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
