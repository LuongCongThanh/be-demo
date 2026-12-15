---
status: in-progress
pr:
blocked-by: []
---

# Rate limit dùng store Redis chung cho mọi instance

## Yêu cầu

**Blocked by:** —

**Nguồn:** rủi ro #1 trong [báo cáo Auth 2026-12-10](../../../reports/module/2026-12-10-auth-module-report.md#rủi-ro-và-đề-xuất).

### Vấn đề

`ThrottlerModule` (`src/app.module.ts`) dùng store trong bộ nhớ của từng process. `EmailThrottlerGuard` (`src/modules/auth/api/guards/email-throttler.guard.ts`) giữ một `Map` riêng theo `route:email`. Khi chạy nhiều instance, mỗi instance đếm riêng nên giới hạn thật nhân lên theo số instance; khởi động lại thì mất bộ đếm. BR-AUTH-07 thay khoá tài khoản bằng rate limit, nên rate limit là lớp chống dò mật khẩu duy nhất còn lại. `docker-compose.yml` đã có service `redis`, nhưng `src` chưa dùng.

### Phạm vi

- Store Redis cho `ThrottlerModule` và cho `EmailThrottlerGuard`.
- Chọn và ghi rõ hành vi khi Redis lỗi: fail-closed cho `login`, `google`, `set-password`; các route còn lại tuỳ quyết định khi làm.
- Khoá đếm khi request không có email: hiện fallback theo IP gộp mọi client sau cùng NAT. Chọn khoá đếm khác hoặc ghi rõ chấp nhận giới hạn này.
- Biến môi trường cho Redis, cập nhật tài liệu cấu hình.

### Tiêu chí hoàn tất

- [x] Hai instance dùng chung một Redis chia chung một bộ đếm (có test).
- [x] Hành vi khi Redis lỗi khớp quyết định và có test.
- [x] Quyết định về khoá đếm sau NAT được ghi lại; nếu đổi khoá thì có test.
- [x] Health check không phụ thuộc Redis (giữ ADR 0008), trừ khi có ADR mới.
- [x] Tài liệu cấu hình và `05-auth-security.md` ghi store mới.

## Kết quả

Hiện thực trên nhánh `feature/107-shared-rate-limit-store`, ngày 2026-12-15. Hồ sơ giao: `.delivery/tickets/107-shared-rate-limit-store/` (spec, plan, report) và `.delivery/evidence/107-shared-rate-limit-store/`.

- **Store:** port `RateLimitStore` (`src/infrastructure/rate-limit/`), adapter Redis (`ioredis`, `REDIS_URL`) dùng chung cho `ThrottlerModule` và `EmailThrottlerGuard`. Cửa sổ trượt như storage trong bộ nhớ của `@nestjs/throttler`, giờ lấy từ Redis `TIME`. Giới hạn và khoá đếm giữ nguyên.
- **Redis lỗi:** app vẫn khởi động. Route có `@Throttle` riêng hoặc `EmailThrottlerGuard` (mọi route Auth, kể cả register, refresh, `PUT /me/password`) trả `503 Rate limit store unavailable`, có khai trong OpenAPI. Route chỉ dùng mức chung 20/phút cho qua và log warn. Đây là cách hiện thực "route bị rate limit fail closed" của ADR 0008, khớp 04-data-flows §13.
- **Khoá sau NAT:** body thiếu email thì `EmailThrottlerGuard` không đếm, ValidationPipe trả 400, mức chung theo IP vẫn áp. Key Redis băm sha256 email.
- **Health:** `@SkipThrottle()`, readiness không chạm Redis.
- **Thêm theo yêu cầu chủ dự án:** `TRUST_PROXY` (Express `trust proxy`, số hop). Production sau load balancer phải đặt đúng, không thì mọi client chung bộ đếm theo IP proxy.
- **Cấu hình và tài liệu:** `REDIS_URL` bắt buộc, `TRUST_PROXY` tuỳ chọn; CI e2e có service Redis. Cập nhật 01-system, 03-api, 05-auth-security, 12-configuration, `modules/auth.md`, `testing/strategy.md`, trạng thái ADR 0008.
- **Kiểm tra:** `npm run lint`, `typecheck`, `npm test` 823/823, `npm run test:e2e` 382 đạt / 6 skip (Redis thật; local cần `FRONTEND_URL` khác rỗng). Test hai instance chung bộ đếm, Redis chết, cửa sổ trượt, `TRUST_PROXY`.
