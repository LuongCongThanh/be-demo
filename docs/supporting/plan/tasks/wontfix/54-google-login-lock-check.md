---
status: wontfix
pr:
blocked-by: []
---

# Đăng nhập Google tôn trọng khoá tài khoản

## Yêu cầu

**Quyết định (2026-12-07): không làm.** [ADR 0022](../../../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md) và BR-AUTH-07 bỏ việc khoá Tài khoản sau nhiều lần đăng nhập sai; Ticket [95](../done/95-drop-login-lockout.md) gỡ các cột `locked_until`… Không còn khoá để Google login phải tôn trọng. Tài khoản Khách hàng bị Vô hiệu hoá (US-1302) bị chặn ở Google login theo Ticket [98](../done/98-google-login-links-pending-account.md). Nội dung dưới đây giữ lại để tham khảo.

**What to build:** Tài khoản đang bị khoá vì đăng nhập sai nhiều lần (`lockedUntil` trong tương lai) không đăng nhập được bằng Google, giống đăng nhập bằng mật khẩu.

**Blocked by:** —

**Nguồn:** follow-up ghi lại khi hoàn tất task 49 (2026-11-30). `SessionService` kiểm `lockedUntil` (`src/modules/identity/auth/application/session.service.ts`), còn `GoogleLoginService.googleLogin` cấp phiên mà không kiểm. Kế hoạch phát hành của workspace xếp việc này vào Phase 1 (`fashion-store/docs/business-implementation/phases/phase-1.md`).

### Phạm vi

- [ ] Google login với Tài khoản có `lockedUntil > now` bị từ chối bằng đúng lỗi và mã HTTP mà đăng nhập mật khẩu trả khi bị khoá; không cấp access token hay refresh token.
- [ ] Hết hạn khoá thì Google login chạy lại bình thường.
- [ ] Google login thành công không xoá hay đặt lại bộ đếm đăng nhập sai của mật khẩu, trừ khi quy tắc hiện có của đăng nhập mật khẩu cũng làm vậy (ghi rõ lựa chọn trong report).
- [ ] Test cho cả ba trường hợp: đang khoá, hết khoá, chưa từng khoá.
- [ ] Swagger không đổi.
