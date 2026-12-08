---
status: todo
pr:
blocked-by: []
---

# Activate accounts by email link and add one set-password endpoint

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Hiện đăng ký nhận mật khẩu và số điện thoại ngay (`RegisterDto`), không nhận đồng ý dữ liệu, rồi xác thực email bằng mã 6 chữ số hạn 10 phút. Email đã có Tài khoản thì trả `409`, lộ việc email tồn tại. [ADR 0022](../../../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md) và US-501, US-503 đổi sang: xác thực email trước bằng **Link kích hoạt**, đặt mật khẩu sau, và mọi phản hồi không lộ email (BR-AUTH-01). Luồng: [business/07 §3.1, §3.5](../../../../canonical/business/07-identity-access.md), [architecture/05-auth-security.md §10.3](../../../../canonical/architecture/05-auth-security.md). API: [architecture/modules/auth.md §4.2–4.3](../../../../canonical/architecture/modules/auth.md#4-api-thiết-kế-mục-tiêu).

**Phạm vi.**

- [ ] Mô hình: `users.password_hash` cho phép null; `UserStatus` thêm `PENDING` (Chờ kích hoạt); họ tên vẫn bắt buộc với Khách hàng; `phone` không bắt buộc lúc đăng ký. Chỉ Tài khoản `ACTIVE` đăng nhập được.
- [ ] Migration dữ liệu cũ, cùng migration với đổi mô hình:
  - Khách hàng tạo bằng Google (`google_subject` có, `phone = '0000000000'`, `email_verified_at` trùng `created_at`; code cũ gán mật khẩu ngẫu nhiên ở `google-login.service.ts`): `password_hash = null`, `phone = null`. Nhờ vậy `hasPassword` (Ticket 100) đúng và khách đặt mật khẩu lần đầu bằng quên mật khẩu.
  - Khách hàng `ACTIVE` có `email_verified_at` null: chuyển `PENDING`, `password_hash = null`. Không gửi thư hàng loạt (email chưa từng xác thực, có thể sai hoặc của người khác); khách nhận Link kích hoạt qua `resend-activation` hoặc `forgot-password`.
  - Ghi số dòng của từng nhóm và hành vi trên vào `## Kết quả`.
- [ ] Bảng `consents` theo [architecture/11-database.md](../../../../canonical/architecture/11-database.md) (phần `consents`), chỉ thêm, không sửa. Đăng ký lưu một dòng `purpose=data_processing`, `granted=true`, `policy_version`, `channel=signup`, `ip_hmac` (CMP-01, CMP-02).
- [ ] `POST /auth/register` body `{ email, fullName, consent, locale }`. Thiếu `consent=true` thì `400`. Luôn trả cùng một phản hồi `202` "Kiểm tra email để kích hoạt tài khoản" (US-501 AC3):
  - email mới: tạo Khách hàng `PENDING`, lưu `emailLocale`/`interfaceLocale` = `locale` (BR-AUTH-10), gửi Link kích hoạt;
  - Khách hàng `PENDING`: gửi Link kích hoạt mới, link cũ hết hiệu lực;
  - Khách hàng `ACTIVE` hoặc `DISABLED`, Tài khoản nội bộ: gửi thư "có người vừa thử đăng ký"; không đổi gì.
- [ ] Một bảng token một lần chung, thay cả `email_verification_tokens` và `password_reset_tokens`. Cột: `user_id`, `type` (`activation`, `password_reset`; Ticket 97 thêm `invitation`), `token_hash`, `expires_at`, `used_at`, `revoked_at`, `created_at`. Hạn 24 giờ cho kích hoạt và 1 giờ cho đặt lại (BR-AUTH-02, 04). Tạo token mới thì đặt `revoked_at` cho token cùng loại còn hạn của Tài khoản đó. Không xoá dòng đã dùng hoặc đã thu hồi: Ticket 97 suy ra trạng thái Lời mời từ chúng. Xoá hẳn hai bảng cũ, không chuyển dữ liệu (mã 6 chữ số không còn route; link đặt lại cũ đổi path nên đằng nào cũng hỏng; hạn tối đa 1 giờ).
- [ ] `POST /auth/resend-activation` body `{ email }`: luôn cùng phản hồi; chỉ Khách hàng `PENDING` nhận link mới. Giới hạn theo email như `forgot-password` hiện tại.
- [ ] `POST /auth/set-password` body `{ token, password }` (BR-AUTH-03 kiểm ở server; ô nhập lại là việc của client). Một transaction: kiểm token chưa dùng, chưa hết hạn; đặt mật khẩu; với `activation` thì `PENDING → ACTIVE`, `email_verified_at = now`; với `password_reset` thì `session_version += 1` và thu hồi mọi refresh token (BR-AUTH-06); đánh dấu token đã dùng. Thành công thì cấp phiên như login. Token sai, đã dùng, quá hạn, bị thu hồi: `400` với `code: invalid_link` ([ADR 0025](../../../../canonical/adr/0025-optional-error-code-for-client-branching.md)).
- [ ] `POST /auth/forgot-password` (US-503, US-1203): Tài khoản `ACTIVE` nhận link đặt lại; Khách hàng `PENDING` nhận Link kích hoạt mới; `DISABLED`, Tài khoản nội bộ `PENDING`, không có Tài khoản: không gửi gì. Mọi link email (kích hoạt, đặt lại, Lời mời) có dạng `{gốc}/set-password?token=…`, gốc là `FRONTEND_URL` cho Khách hàng, `CMS_URL` (biến mới, khai ở [architecture/12-configuration.md](../../../../canonical/architecture/12-configuration.md)) cho Tài khoản nội bộ. Storefront và CMS dựng trang ở đúng path này (Storefront Ticket 81, CMS Ticket 13); bỏ path `/reset-password` cũ. Khách hàng chỉ có Google (chưa có mật khẩu) đặt mật khẩu lần đầu bằng luồng này (US-503 AC4).
- [ ] Trường `code` tuỳ chọn trong response lỗi theo [ADR 0025](../../../../canonical/adr/0025-optional-error-code-for-client-branching.md): lỗi nghiệp vụ dùng chung nhận `code`, `AllExceptionsFilter` trả `code` khi có, schema lỗi trong OpenAPI khai `code`. Lỗi chung của BR-AUTH-01 (đăng nhập sai, `PENDING`, `DISABLED`) **không** có `code` và giữ nguyên body. Cập nhật `conventions/error-logging-conventions.md`.
- [ ] Gỡ `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/reset-password`, mã 6 chữ số và `MAX_VERIFY_ATTEMPTS`.
- [ ] Email: Link kích hoạt, thư "có người thử đăng ký", link đặt lại, theo [business/07 §5](../../../../canonical/business/07-identity-access.md#5-email-của-luồng-định-danh), song ngữ vi/en cho Khách hàng.
- [ ] Test e2e: mỗi nhánh của đăng ký nhận cùng phản hồi và đúng thư (kiểm bằng mail sink); kích hoạt rồi được đăng nhập; link dùng lại, quá hạn, bị thay đều `400` với `code: invalid_link`; migration dữ liệu cũ (unit hoặc test migration cho hai nhóm ở trên); Tài khoản `PENDING` đăng nhập bằng mật khẩu thì `401` lỗi chung; đặt lại mật khẩu thu hồi mọi phiên.
- [ ] Viết lại `architecture/modules/auth.md` §5.1, §10, `05-auth-security.md` §9.2 và `11-database.md` (`password_hash` null, `PENDING`, bảng token) cho khớp.

**Ngoài phạm vi.**

- Gắn đơn vãng lai cùng email khi kích hoạt (BR-ORD-08, US-501 AC7): Ticket [30](./30-buyer-order-access/spec.md). Ticket này chỉ cần để lại một điểm gọi rõ ràng sau khi kích hoạt thành công.
- Chặn email của Tài khoản Đã ẩn danh (BR-AUTH-09): Ticket [36](./36-compliance-operations-reporting/spec.md).
- Lời mời Quản lý shop (Ticket 97), Google (Ticket 98).

**Thứ tự merge.** Thứ tư trong loạt ADR 0022: 95 → 94 → 99 → 96 → 98 → 97 → 100 → 101. Rebase và tạo lại migration sau khi Ticket đứng trước đã merge ([README](../../README.md#thứ-tự-thực-hiện)).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI có `register` mới, `resend-activation`, `set-password`; không còn 3 route cũ. Breaking Change.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
