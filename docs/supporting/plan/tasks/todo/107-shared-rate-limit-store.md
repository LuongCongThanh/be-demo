---
status: todo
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

- [ ] Hai instance dùng chung một Redis chia chung một bộ đếm (có test).
- [ ] Hành vi khi Redis lỗi khớp quyết định và có test.
- [ ] Quyết định về khoá đếm sau NAT được ghi lại; nếu đổi khoá thì có test.
- [ ] Health check không phụ thuộc Redis (giữ ADR 0008), trừ khi có ADR mới.
- [ ] Tài liệu cấu hình và `05-auth-security.md` ghi store mới.
