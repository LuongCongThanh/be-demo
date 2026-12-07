---
status: todo
pr:
blocked-by: []
---

# Activate accounts by email link and add one set-password endpoint

Cross-repo blocked by: —

Work Item: `P2-IDN-BE-96` trong Phase 2.

## Yêu cầu

**Vấn đề.** Hiện đăng ký nhận mật khẩu và số điện thoại ngay (`RegisterDto`), không nhận đồng ý dữ liệu, rồi xác thực email bằng mã 6 chữ số hạn 10 phút. Email đã có Tài khoản thì trả `409`, lộ việc email tồn tại. [ADR 0022](../../../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md) và US-501, US-503 đổi sang: xác thực email trước bằng **Link kích hoạt**, đặt mật khẩu sau, và mọi phản hồi không lộ email (BR-AUTH-01). Luồng: [business/07 §3.1, §3.5](../../../../canonical/business/07-identity-access.md), [architecture/05-auth-security.md §10.3](../../../../canonical/architecture/05-auth-security.md). API: [architecture/modules/identity.md §4.2–4.3](../../../../canonical/architecture/modules/identity.md#4-api-thiết-kế-mục-tiêu).

**Phạm vi.**

- [ ] Mô hình: `users.password_hash` cho phép null; `UserStatus` thêm `PENDING` (Chờ kích hoạt); họ tên vẫn bắt buộc với Khách hàng; `phone` không bắt buộc lúc đăng ký. Chỉ Tài khoản `ACTIVE` đăng nhập được.
- [ ] Bảng `consents` theo [architecture/11-database.md](../../../../canonical/architecture/11-database.md) (phần `consents`), chỉ thêm, không sửa. Đăng ký lưu một dòng `purpose=data_processing`, `granted=true`, `policy_version`, `channel=signup`, `ip_hmac` (CMP-01, CMP-02).
- [ ] `POST /auth/register` body `{ email, fullName, consent, locale }`. Thiếu `consent=true` thì `400`. Luôn trả cùng một phản hồi `202` "Kiểm tra email để kích hoạt tài khoản" (US-501 AC3):
  - email mới: tạo Khách hàng `PENDING`, lưu `emailLocale`/`interfaceLocale` = `locale` (BR-AUTH-10), gửi Link kích hoạt;
  - Khách hàng `PENDING`: gửi Link kích hoạt mới, link cũ hết hiệu lực;
  - Khách hàng `ACTIVE` hoặc `DISABLED`, Tài khoản nội bộ: gửi thư "có người vừa thử đăng ký"; không đổi gì.
- [ ] Token một lần chung cho Link kích hoạt và link đặt lại: lưu hash, có loại (`activation`, `password_reset`; Ticket 97 thêm `invitation`), hạn 24 giờ cho kích hoạt và 1 giờ cho đặt lại (BR-AUTH-02, 04). Tạo token mới thì thu hồi token cùng loại còn hạn của Tài khoản đó. Thay bảng `email_verification_tokens` và `password_reset_tokens` bằng một bảng nếu gọn hơn; ghi lựa chọn vào `## Kết quả`.
- [ ] `POST /auth/resend-activation` body `{ email }`: luôn cùng phản hồi; chỉ Khách hàng `PENDING` nhận link mới. Giới hạn theo email như `forgot-password` hiện tại.
- [ ] `POST /auth/set-password` body `{ token, password }` (BR-AUTH-03 kiểm ở server; ô nhập lại là việc của client). Một transaction: kiểm token chưa dùng, chưa hết hạn; đặt mật khẩu; với `activation` thì `PENDING → ACTIVE`, `email_verified_at = now`; với `password_reset` thì `session_version += 1` và thu hồi mọi refresh token (BR-AUTH-06); đánh dấu token đã dùng. Thành công thì cấp phiên như login. Token sai, đã dùng, quá hạn: `400` cùng một mã lỗi "link không còn hiệu lực".
- [ ] `POST /auth/forgot-password` (US-503, US-1203): Tài khoản `ACTIVE` nhận link đặt lại; Khách hàng `PENDING` nhận Link kích hoạt mới; `DISABLED`, Tài khoản nội bộ `PENDING`, không có Tài khoản: không gửi gì. Mọi link email (kích hoạt, đặt lại, Lời mời) có dạng `{gốc}/set-password?token=…`, gốc là `FRONTEND_URL` cho Khách hàng, `CMS_URL` (biến mới, khai ở [architecture/12-configuration.md](../../../../canonical/architecture/12-configuration.md)) cho Tài khoản nội bộ. Storefront và CMS dựng trang ở đúng path này (Storefront Ticket 81, CMS Ticket 13); bỏ path `/reset-password` cũ. Khách hàng chỉ có Google (chưa có mật khẩu) đặt mật khẩu lần đầu bằng luồng này (US-503 AC4).
- [ ] Gỡ `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/reset-password`, mã 6 chữ số và `MAX_VERIFY_ATTEMPTS`.
- [ ] Email: Link kích hoạt, thư "có người thử đăng ký", link đặt lại, theo [business/07 §5](../../../../canonical/business/07-identity-access.md#5-email-của-luồng-định-danh), song ngữ vi/en cho Khách hàng.
- [ ] Test e2e: mỗi nhánh của đăng ký nhận cùng phản hồi và đúng thư (kiểm bằng mail sink); kích hoạt rồi được đăng nhập; link dùng lại, quá hạn, bị thay đều `400`; Tài khoản `PENDING` đăng nhập bằng mật khẩu thì `401` lỗi chung; đặt lại mật khẩu thu hồi mọi phiên.
- [ ] Viết lại `architecture/modules/identity.md` §5.1, §10, `05-auth-security.md` §9.2 và `11-database.md` (`password_hash` null, `PENDING`, bảng token) cho khớp.

**Ngoài phạm vi.**

- Gắn đơn vãng lai cùng email khi kích hoạt (BR-ORD-08, US-501 AC7): Ticket [30](./30-buyer-order-access/spec.md). Ticket này chỉ cần để lại một điểm gọi rõ ràng sau khi kích hoạt thành công.
- Chặn email của Tài khoản Đã ẩn danh (BR-AUTH-09): Ticket [36](./36-compliance-operations-reporting/spec.md).
- Lời mời Quản lý shop (Ticket 97), Google (Ticket 98).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI có `register` mới, `resend-activation`, `set-password`; không còn 3 route cũ. Breaking Change.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
