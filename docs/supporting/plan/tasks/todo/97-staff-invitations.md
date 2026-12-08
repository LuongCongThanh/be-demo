---
status: todo
pr:
blocked-by: [94-two-fixed-roles, 96-link-activation-and-set-password]
---

# Invite Staff by email instead of setting their password

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Admin tạo Quản lý shop kèm mật khẩu ban đầu (`CreateStaffDto.password`), nên Admin biết mật khẩu của người khác; chưa sửa được email Quản lý shop. US-1001 và US-1201 đổi sang **Lời mời**: Admin chỉ nhập email, người được mời tự đặt mật khẩu. Luồng và trạng thái: [business/07 §2.2, §2.3, §3.3](../../../../canonical/business/07-identity-access.md). API: [architecture/modules/user-profile.md §4.4](../../../../canonical/architecture/modules/user-profile.md#44-chỉ-back-office-chỉ-admin-7).

**Phạm vi.**

- [ ] `POST /admin/staff` body chỉ `{ email }`. Email đã thuộc bất kỳ Tài khoản nào: `409` "Email đã được sử dụng" (ngoại lệ duy nhất của BR-AUTH-01). Tạo Tài khoản `STAFF` `PENDING`, không có mật khẩu, họ tên để trống, rồi gửi Lời mời (token loại `invitation`, 24 giờ, của Ticket 96). Thư tiếng Việt, link `{CMS_URL}/set-password?token=…`.
- [ ] Lời mời có trạng thái Đang chờ, Đã chấp nhận, Hết hạn. Không có bảng `invitations` riêng: trạng thái suy ra từ dòng token loại `invitation` mới nhất trong bảng token của Ticket 96 (`used_at` có: Đã chấp nhận; `revoked_at` có hoặc quá `expires_at`: Hết hạn; còn lại: Đang chờ). Hết hạn khi quá 24 giờ, khi gửi lại, khi đổi email, khi vô hiệu hoá (đặt `revoked_at`).
- [ ] `POST /auth/set-password` với token `invitation`: chỉ `STAFF PENDING`, một giao dịch dùng token, đặt mật khẩu, xác thực email, chuyển `ACTIVE`, Lời mời Đã chấp nhận và cấp phiên back-office với version hiện tại. Không yêu cầu consent của Khách hàng. Link bị vô hiệu hoá/đổi email không dùng được; dùng quy tắc khoá Tài khoản của 96.
- [ ] `POST /admin/staff/:id/invitations`: chỉ Tài khoản `PENDING`; Lời mời cũ hết hạn, gửi Lời mời mới.
- [ ] `PATCH /admin/staff/:id` `{ fullName?, email? }`. Đổi email: email mới chưa thuộc Tài khoản nào (`409` nếu có); một transaction gồm đổi email, xoá mật khẩu, `PENDING`, `session_version += 1`, thu hồi refresh token, Lời mời cũ hết hạn, ghi audit; rồi gửi Lời mời mới tới email mới (US-1001 AC5).
- [ ] Bảng **Lần khoá** do `auth` sở hữu (vì `auth` sở hữu Trạng thái Tài khoản): `user_id`, `disabled_by`, `disabled_at`, `reason` (null được), chỉ thêm, không sửa. `AuthService.disableAccount({ accountId, actorId, reason? })` trong một transaction đặt `DISABLED`, `session_version += 1`, thu hồi refresh token và mọi token email còn hạn, ghi một Lần khoá. Ticket 101 dùng lại hàm này và bắt buộc `reason` cho Khách hàng.
- [ ] `POST /admin/staff/:id/disable` `{ reason? }`: gọi `disableAccount`; thu hồi mọi phiên ngay, Lời mời đang chờ hết hạn. `POST /admin/staff/:id/enable`: có mật khẩu thì `ACTIVE`, chưa có thì `PENDING` (Admin gửi lại Lời mời).
- [ ] `GET /admin/staff` và `GET /admin/staff/:id` trả thêm trạng thái Lời mời gần nhất và thời điểm hết hạn; `fullName` có thể null.
- [ ] Không thao tác nào áp lên Tài khoản Admin hoặc Khách hàng; trả `404`.
- [ ] Mọi thao tác ghi có audit **trong cùng giao dịch** với thay đổi của Auth, Hồ sơ và Lần khoá; `user-profile` mở giao dịch, gọi `AuthService`, ghi audit qua port hiện có. Gửi thư sau commit. Lỗi audit rollback cả thay đổi, không để Tài khoản bị đổi mà thiếu dấu vết.
- [ ] Cho phép `fullName=null` xuyên suốt schema, Account model, kết quả/DTO đăng nhập và response Staff; không chỉ sửa danh sách Staff. Bỏ giả định chuỗi không null ở mapper; Khách hàng mới vẫn bắt buộc họ tên theo 103.
- [ ] Staff cũ chưa có lịch sử Lời mời trả trạng thái/thời điểm Lời mời là null, không suy đoán Đã chấp nhận từ mật khẩu hoặc tạo Lời mời giả. Tài khoản đã ở trạng thái đích khi disable/enable giữ hành vi idempotent hiện tại, không ghi thêm Lần khoá/audit; thao tác trên Admin/Khách hàng trả `404` như bộ lọc Staff hiện có.
- [ ] Test e2e: mời → đặt mật khẩu → đăng nhập back-office; mời email đã dùng (kể cả Khách hàng) `409`; gửi lại làm link cũ `400`; đổi email làm phiên cũ `401` và gửi Lời mời mới; vô hiệu hoá làm Lời mời đang chờ không dùng được; bật lại hai nhánh; Staff cũ không có Lời mời; đăng nhập với `fullName=null`; rollback audit. Test đồng thời: đổi email/khoá với dùng Lời mời, reset hoặc refresh; sau thao tác khoá/đổi email hoàn tất không còn token/phiên cũ hợp lệ.
- [ ] Sửa `architecture/modules/user-profile.md` §6, `auth.md` §10, `05-auth-security.md` §9.2; `11-database.md` thêm bảng Lần khoá.

**Ngoài phạm vi.** Màn hình CMS (CMS Ticket 13, 14). Họ tên Quản lý shop: người được mời tự sửa qua `PATCH /me` (Ticket 100) hoặc Admin sửa qua `PATCH /admin/staff/:id`; `set-password` không nhận họ tên, back-office hiện email khi họ tên trống (business/07 §3.3).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện). Rebase/tạo lại migration chưa phát hành sau ticket đứng trước khi cần; không chạy migration hoặc deploy riêng mỗi PR. Bản triển khai cuối chờ Backend, CMS và Storefront cùng sẵn sàng (ADR 0026).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI: `POST /admin/staff` đổi body, thêm `/admin/staff/{id}/invitations`, `PATCH` nhận `email`. Breaking Change.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
