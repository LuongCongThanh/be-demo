---
status: todo
pr:
blocked-by:
  - 103-signup-activation-and-consent
  - 98-google-login-links-pending-account
  - 105-remove-guest-checkout
---

# Hoàn thiện lựa chọn email marketing

## Yêu cầu

**Nguồn:** US-509, CMP-02/03, Ticket 36.

- [ ] Khi đăng ký email hoặc lần đầu đăng nhập Google, email marketing là lựa chọn riêng, tự nguyện và không tick sẵn; không ảnh hưởng việc tạo hoặc đăng nhập Tài khoản.
- [ ] Khách hàng xem, đổi hoặc rút lựa chọn trong cài đặt Tài khoản. Mỗi lần đổi tạo một Bằng chứng đồng ý riêng.
- [ ] Dùng bảng và interface của Ticket 103, không tạo cơ chế lưu thứ hai. Backend ghi `PRIVACY_POLICY_VERSION` đang hiệu lực; client không gửi phiên bản.
- [ ] Không hỏi lựa chọn ở checkout. MVP không gửi email marketing.
- [ ] Cập nhật test và traceability cho các nhánh signup, Google lần đầu, đổi và rút lựa chọn.
