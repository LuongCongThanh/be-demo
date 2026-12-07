---
status: todo
pr:
blocked-by: [96-link-activation-and-set-password]
---

# Google login activates a pending customer and asks for consent once

Cross-repo blocked by: —

Work Item: `P2-IDN-BE-98` trong Phase 2.

## Yêu cầu

**Vấn đề.** `POST /auth/google` hiện tạo Khách hàng mà không hỏi đồng ý dữ liệu, và trả `401 Email is not verified` khi email thuộc Khách hàng chưa xác thực. US-502 AC2–AC4 và [business/07 §3.2](../../../../canonical/business/07-identity-access.md#32-đăng-nhập-google-trên-storefront-us-502) đổi hành vi.

**Phạm vi.**

- [ ] Body `{ idToken, consent?, locale? }`. Email Google chưa có Tài khoản: thiếu `consent=true` thì trả lỗi riêng `consent_required` (client hiện checkbox rồi gọi lại); có thì tạo Khách hàng `ACTIVE`, `email_verified_at = now`, liên kết `google_subject`, lưu `emailLocale`/`interfaceLocale` = `locale` (BR-AUTH-10; thiếu thì `vi`), lưu một dòng `consents` (`channel=signup`).
- [ ] Email thuộc Khách hàng `PENDING`: liên kết Google, chuyển `ACTIVE`, `email_verified_at = now`, Link kích hoạt còn hạn hết hiệu lực (US-502 AC3).
- [ ] Email thuộc Khách hàng `ACTIVE`: liên kết nếu chưa, đăng nhập.
- [ ] Email thuộc Khách hàng `DISABLED` hoặc Tài khoản nội bộ: `401` lỗi chung như sai mật khẩu (BR-AUTH-01, 08).
- [ ] Không còn luật xoá mật khẩu khi liên kết Google (ADR 0022 mục Hệ quả).
- [ ] Hai nhánh tạo mới và kích hoạt để lại cùng điểm gọi "Tài khoản vừa kích hoạt" như Ticket 96, để Ticket 30 gắn đơn vãng lai.
- [ ] Test: unit cho 5 nhánh trên với `GoogleIdentityVerifier` giả; e2e nhánh `consent_required` rồi gọi lại thành công.

**Ngoài phạm vi.** Header `X-Client-Surface` (Ticket 99). Email của Tài khoản Đã ẩn danh (Ticket 36).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI khai `consent`, `locale` và lỗi `consent_required`. Breaking Change (hành vi lần đầu đổi).
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
