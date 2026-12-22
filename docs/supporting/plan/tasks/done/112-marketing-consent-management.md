---
status: done
pr: #345
blocked-by:
  - 103-signup-activation-and-consent
  - 98-google-login-links-pending-account
  - 105-remove-guest-checkout
---

# Hoàn thiện lựa chọn email marketing

## Yêu cầu

**Nguồn:** US-509, CMP-02/03, Ticket 36.

- [x] Khi đăng ký email hoặc lần đầu đăng nhập Google, email marketing là lựa chọn riêng, tự nguyện và không tick sẵn; không ảnh hưởng việc tạo hoặc đăng nhập Tài khoản.
- [x] Khách hàng xem, đổi hoặc rút lựa chọn trong cài đặt Tài khoản. Mỗi lần đổi tạo một Bằng chứng đồng ý riêng.
- [x] Dùng bảng và interface của Ticket 103, không tạo cơ chế lưu thứ hai. Backend ghi `PRIVACY_POLICY_VERSION` đang hiệu lực; client không gửi phiên bản.
- [x] Không hỏi lựa chọn ở checkout. MVP không gửi email marketing.
- [x] Cập nhật test và traceability cho các nhánh signup, Google lần đầu, đổi và rút lựa chọn.

## Kết quả

- PR #345. `POST /auth/register` và `POST /auth/google` nhận `marketingConsent?` riêng, không bắt buộc: có field thì ghi một dòng `consents` `MARKETING_EMAIL` (`SIGNUP` khi tạo Tài khoản; Tài khoản Google đã có mà chưa chọn thì `ACCOUNT`, đã chọn thì giữ nguyên), không bao giờ chặn đăng ký hay đăng nhập.
- `GET`/`PATCH /me/consents/marketing-email` (chỉ Khách hàng) đọc, đưa, đổi hoặc rút lựa chọn; mỗi lần đổi là một dòng `ACCOUNT` mới, gửi lại đúng giá trị đang có thì không ghi. Route ở `administration/compliance`.
- Dùng bảng `consents` và Port `ConsentEvidence` của Ticket 103; backend ghi `PRIVACY_POLICY_VERSION`, client gửi `policyVersion` nhận 400. `users` không có cột cờ marketing. Checkout từ chối `marketingConsent`; MVP không gửi email marketing.
- Kiểm với setup Google thật tạm bỏ qua vì dự án chưa có cấu hình Google: nhánh Google chỉ được kiểm bằng verifier giả của e2e (chủ dự án quyết định ngày 2026-12-22). Khi có cấu hình Google, chạy lại đăng nhập Google lần đầu kèm `marketingConsent` với tài khoản Google thật.
- Kiểm tra: unit 112/112 (7 file liên quan), e2e 57/57 (auth-register, auth-google, me-marketing-consent, checkout); traceability CMP-03 `PASS`.
