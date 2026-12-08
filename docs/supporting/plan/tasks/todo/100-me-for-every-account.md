---
status: todo
pr:
blocked-by: [94-two-fixed-roles, 96-link-activation-and-set-password]
---

# Serve /me to every account type and add PUT /me/password

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Có hai chỗ đọc Tài khoản đang đăng nhập: `GET /auth/me` (mọi loại, kèm Quyền) và `GET`/`PATCH /me` (chỉ `CUSTOMER`). Chưa có đổi mật khẩu khi đang đăng nhập. US-506, US-507, US-1204 và [architecture/modules/user-profile.md §4.2](../../../../canonical/architecture/modules/user-profile.md#42-dùng-chung-mọi-loại-tài-khoản-2), [auth.md §4.2](../../../../canonical/architecture/modules/auth.md#42-dùng-chung-mọi-loại-tài-khoản-7) gộp lại.

**Phạm vi.**

- [ ] `GET /me` cho mọi loại Tài khoản: `id`, `email`, `fullName`, `accountType`. Khách hàng thêm `phone`, `interfaceLocale`, `emailLocale`, `hasPassword`, `googleLinked`. Tài khoản nội bộ thêm Vai trò (`ADMIN`/`STAFF`) và `permissions` (tính từ hằng số của Ticket 94; đây là nơi duy nhất client đọc Quyền, JWT không còn claim `permissions`). `hasPassword` đúng với Khách hàng tạo bằng Google trước đây nhờ migration của Ticket 96.
- [ ] `PATCH /me`: mọi loại sửa `fullName`; Khách hàng sửa thêm `phone`, `interfaceLocale`, `emailLocale`. Không sửa email (US-506 AC2, US-1204 AC1). Trường không thuộc loại Tài khoản: `400`.
- [ ] `PUT /me/password` `{ currentPassword, newPassword }` cho mọi loại (BR-AUTH-03). Sai mật khẩu hiện tại: `400`, không đổi. Tài khoản chưa có mật khẩu (chỉ Google, cần `password_hash` null của Ticket 96): `400`, hướng dẫn dùng quên mật khẩu (US-507 AC3). Thành công: `session_version += 1`, thu hồi mọi refresh token khác, trả access token mới và đặt refresh cookie mới cho phiên đang dùng (BR-AUTH-06).
- [ ] `/me/addresses` giữ nguyên, chỉ `CUSTOMER`.
- [ ] Gỡ `GET /auth/me`.
- [ ] Test e2e: `GET /me` cho ba loại; `PATCH /me` Quản lý shop gửi `phone` thì `400`; đổi mật khẩu giữ phiên hiện tại và làm phiên thứ hai `401`.

**Ngoài phạm vi.** Màn hình (CMS Ticket 15, Storefront Ticket 50 và 82).

**Thứ tự merge.** Thứ bảy trong loạt ADR 0022: 95 → 94 → 99 → 96 → 98 → 97 → 100 → 101. Rebase và tạo lại migration sau khi Ticket đứng trước đã merge ([README](../../README.md#thứ-tự-thực-hiện)).

**Tiêu chí hoàn tất.**

- [ ] Breaking Change (`GET /auth/me` bị gỡ, `/me` đổi phạm vi).
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
