---
status: todo
pr:
blocked-by: [94-two-fixed-roles, 96-shared-email-tokens-and-set-password, 104-legacy-auth-data-conversion]
---

# Serve /me to every account type and add PUT /me/password

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Có hai chỗ đọc Tài khoản đang đăng nhập: `GET /auth/me` (mọi loại, kèm Quyền) và `GET`/`PATCH /me` (chỉ `CUSTOMER`). Chưa có đổi mật khẩu khi đang đăng nhập. US-506, US-507, US-1204 và [architecture/modules/user-profile.md §4.2](../../../../canonical/architecture/modules/user-profile.md#42-dùng-chung-mọi-loại-tài-khoản-2), [auth.md §4.2](../../../../canonical/architecture/modules/auth.md#42-dùng-chung-mọi-loại-tài-khoản-7) gộp lại.

**Phạm vi.**

- [ ] `GET /me` cho mọi loại Tài khoản: `id`, `email`, `fullName`, `accountType`. Khách hàng thêm `phone`, `interfaceLocale`, `emailLocale`, `hasPassword`, `googleLinked`. Tài khoản nội bộ thêm Vai trò (`ADMIN`/`STAFF`) và `permissions` (tính từ hằng số của Ticket 94; đây là nơi duy nhất client đọc Quyền, JWT không còn claim `permissions`). `hasPassword` nghĩa là `password_hash != null`; giữ giới hạn với Google cũ không rõ nguồn gốc hash theo Ticket 104, không xoá mật khẩu để ép cờ này thành false.
- [ ] `PATCH /me`: mọi loại sửa `fullName`; Khách hàng sửa thêm `phone`, `interfaceLocale`, `emailLocale`. Không sửa email (US-506 AC2, US-1204 AC1). Trường không thuộc loại Tài khoản: `400`.
- [ ] `PUT /me/password` `{ currentPassword, newPassword }` cho mọi loại (BR-AUTH-03). Sai mật khẩu hiện tại: `400`, không đổi. Tài khoản chưa có mật khẩu (chỉ Google, cần `password_hash` null của Ticket 96): `400`, hướng dẫn dùng quên mật khẩu (US-507 AC3). Thành công: trong một giao dịch khoá Tài khoản, kiểm lại mật khẩu/version/trạng thái, đổi mật khẩu, `session_version += 1`, thu hồi **mọi refresh token cũ**, cấp cặp token mới với version mới cho trình duyệt gọi (BR-AUTH-06). Mọi access token cũ kể cả của trình duyệt này mất hiệu lực; UI tiếp tục đăng nhập bằng cặp mới. Không cần `sessionId` hay ngoại lệ cho token cũ. Gửi cookie mới ở response chỉ sau commit; lỗi phải giữ nguyên mật khẩu và phiên. Cookie refresh có Path `/api/v1/auth` nên không dựa vào việc nó được gửi tới `/api/v1/me/password`.
- [ ] `POST /auth/logout-all` tăng `session_version` và thu hồi mọi refresh token trong cùng giao dịch; token access cũ không tiếp tục dùng tới hết TTL. Không cấp phiên mới cho thao tác đăng xuất mọi thiết bị.
- [ ] Log lỗi gửi mail (`registration.service.ts`, `password-reset.service.ts`) không chứa địa chỉ email: kiểm object lỗi của mailer, che email trước khi log; ghi kết quả kiểm tra vào `## Kết quả` (rủi ro #5 của [báo cáo Auth 2026-12-10](../../../reports/module/2026-12-10-auth-module-report.md#rủi-ro-và-đề-xuất)).
- [ ] `/me/addresses` giữ nguyên, chỉ `CUSTOMER`.
- [ ] Gỡ `GET /auth/me`.
- [ ] Test e2e: `GET /me` cho ba loại; `PATCH /me` Quản lý shop gửi `phone` thì `400`; đổi mật khẩu cho cả ba loại, cặp token mới của trình duyệt gọi dùng được, access/refresh cũ của cả hai thiết bị đều `401`; sai mật khẩu hoặc Google chưa có mật khẩu không đổi dữ liệu/phiên. Test browser cookie thực tế, không chỉ gán thủ công Cookie trong HTTP test. Test refresh đồng thời với đổi mật khẩu và logout-all không sinh lại phiên version cũ; logout-all làm mọi access/refresh cũ `401`.

**Ngoài phạm vi.** Màn hình (CMS Ticket 15, Storefront Ticket 50 và 82).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện).

**Tiêu chí hoàn tất.**

- [ ] Breaking Change (`GET /auth/me` bị gỡ, `/me` đổi phạm vi).
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
