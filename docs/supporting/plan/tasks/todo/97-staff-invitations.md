---
status: todo
pr:
blocked-by: [94-two-fixed-roles, 96-link-activation-and-set-password]
---

# Invite Staff by email instead of setting their password

Cross-repo blocked by: —

Work Item: `P2-IDN-BE-97` trong Phase 2.

## Yêu cầu

**Vấn đề.** Admin tạo Quản lý shop kèm mật khẩu ban đầu (`CreateStaffDto.password`), nên Admin biết mật khẩu của người khác; chưa sửa được email Quản lý shop. US-1001 và US-1201 đổi sang **Lời mời**: Admin chỉ nhập email, người được mời tự đặt mật khẩu. Luồng và trạng thái: [business/07 §2.2, §2.3, §3.3](../../../../canonical/business/07-identity-access.md). API: [architecture/modules/identity.md §4.4](../../../../canonical/architecture/modules/identity.md#44-chỉ-back-office-chỉ-admin-7).

**Phạm vi.**

- [ ] `POST /admin/staff` body chỉ `{ email }`. Email đã thuộc bất kỳ Tài khoản nào: `409` "Email đã được sử dụng" (ngoại lệ duy nhất của BR-AUTH-01). Tạo Tài khoản `STAFF` `PENDING`, không có mật khẩu, họ tên để trống, rồi gửi Lời mời (token loại `invitation`, 24 giờ, của Ticket 96). Thư tiếng Việt, link `{CMS_URL}/set-password?token=…`.
- [ ] Lời mời có trạng thái Đang chờ, Đã chấp nhận, Hết hạn và được giữ lại để hiện trạng thái. Hết hạn khi quá 24 giờ, khi gửi lại, khi đổi email, khi vô hiệu hoá.
- [ ] `POST /auth/set-password` với token `invitation`: `PENDING → ACTIVE`, Lời mời Đã chấp nhận, cấp phiên back-office.
- [ ] `POST /admin/staff/:id/invitations`: chỉ Tài khoản `PENDING`; Lời mời cũ hết hạn, gửi Lời mời mới.
- [ ] `PATCH /admin/staff/:id` `{ fullName?, email? }`. Đổi email: email mới chưa thuộc Tài khoản nào (`409` nếu có); một transaction gồm đổi email, xoá mật khẩu, `PENDING`, `session_version += 1`, thu hồi refresh token, Lời mời cũ hết hạn, ghi audit; rồi gửi Lời mời mới tới email mới (US-1001 AC5).
- [ ] `POST /admin/staff/:id/disable`: thu hồi mọi phiên ngay, Lời mời đang chờ hết hạn. `POST /admin/staff/:id/enable`: có mật khẩu thì `ACTIVE`, chưa có thì `PENDING` (Admin gửi lại Lời mời).
- [ ] `GET /admin/staff` và `GET /admin/staff/:id` trả thêm trạng thái Lời mời gần nhất và thời điểm hết hạn; `fullName` có thể null.
- [ ] Không thao tác nào áp lên Tài khoản Admin (`404` hoặc `403`, ghi lựa chọn vào Kết quả).
- [ ] Mọi thao tác ghi có audit như hiện tại.
- [ ] Test e2e: mời → đặt mật khẩu → đăng nhập back-office; mời email đã dùng (kể cả Khách hàng) `409`; gửi lại làm link cũ `400`; đổi email làm phiên cũ `401` và gửi Lời mời mới; vô hiệu hoá làm Lời mời đang chờ không dùng được; bật lại hai nhánh.
- [ ] Sửa `architecture/modules/identity.md` §10, `05-auth-security.md` §9.2.

**Ngoài phạm vi.** Màn hình CMS (CMS Ticket 13, 14).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI: `POST /admin/staff` đổi body, thêm `/admin/staff/{id}/invitations`, `PATCH` nhận `email`. Breaking Change.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
