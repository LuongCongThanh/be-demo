---
status: todo
pr:
blocked-by: []
---

# Drop account lockout after failed logins

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** `SessionService` khoá Tài khoản 15 phút sau 5 lần đăng nhập sai, dùng các cột `failed_login_count`, `failed_login_started_at`, `locked_until`, `lock_cycles_24h`, `lock_cycles_started_at`. BR-AUTH-07 và [ADR 0022](../../../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md) bỏ khoá này; chống dò mật khẩu chỉ bằng rate limit theo mạng ([architecture/05-auth-security.md §7](../../../../canonical/architecture/05-auth-security.md)).

**Phạm vi.**

- [ ] Gỡ logic đếm sai và khoá trong `session.service.ts`, gỡ trường liên quan khỏi `LoginState` và `AccountRepository`.
- [ ] Migration xoá 5 cột trên của `users`.
- [ ] Sai mật khẩu bao nhiêu lần cũng chỉ nhận `401` lỗi chung (BR-AUTH-01); rate limit theo IP của `POST /auth/login` giữ nguyên.
- [ ] Test: unit sai mật khẩu 6 lần liên tiếp rồi đúng mật khẩu thì vẫn đăng nhập được; e2e `auth-rate-limiting` vẫn đạt. Bỏ test lockout tự động; giữ test Tài khoản bị chủ động vô hiệu hoá vẫn không đăng nhập được và giữ rate limit. Không bỏ cơ chế thu hồi phiên khi Admin/Quản lý shop khoá Tài khoản.
- [ ] Sửa `architecture/05-auth-security.md` §9.2 và `architecture/11-database.md` cho khớp.

**Ngoài phạm vi.** Ticket [54](../wontfix/54-google-login-lock-check/spec.md) đã chuyển `wontfix` vì việc này.

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện). Rebase/tạo lại migration chưa phát hành sau ticket đứng trước khi cần; không chạy migration hoặc deploy riêng mỗi PR. Bản triển khai cuối chờ Backend, CMS và Storefront cùng sẵn sàng (ADR 0026).

**Tiêu chí hoàn tất.**

- [ ] Không còn tham chiếu `lockedUntil`, `failedLoginCount`, `lockCycles24h` trong `src/` và `test/`.
- [ ] Swagger không đổi (khoá không lộ ra API).
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
