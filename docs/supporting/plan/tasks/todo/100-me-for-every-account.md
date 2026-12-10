---
status: in-progress
pr:
blocked-by: [94-two-fixed-roles, 96-shared-email-tokens-and-set-password, 104-legacy-auth-data-conversion]
---

# Serve /me to every account type and add PUT /me/password

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Có hai chỗ đọc Tài khoản đang đăng nhập: `GET /auth/me` (mọi loại, kèm Quyền) và `GET`/`PATCH /me` (chỉ `CUSTOMER`). Chưa có đổi mật khẩu khi đang đăng nhập. US-506, US-507, US-1204 và [architecture/modules/user-profile.md §4.2](../../../../canonical/architecture/modules/user-profile.md#42-dùng-chung-mọi-loại-tài-khoản-2), [auth.md §4.2](../../../../canonical/architecture/modules/auth.md#42-dùng-chung-mọi-loại-tài-khoản-7) gộp lại.

**Phạm vi.**

- [x] `GET /me` cho mọi loại Tài khoản: `id`, `email`, `fullName`, `accountType`. Khách hàng thêm `phone`, `interfaceLocale`, `emailLocale`, `hasPassword`, `googleLinked`. Tài khoản nội bộ thêm Vai trò (`ADMIN`/`STAFF`) và `permissions` (tính từ hằng số của Ticket 94; đây là nơi duy nhất client đọc Quyền, JWT không còn claim `permissions`). `hasPassword` nghĩa là `password_hash != null`; giữ giới hạn với Google cũ không rõ nguồn gốc hash theo Ticket 104, không xoá mật khẩu để ép cờ này thành false.
- [x] `PATCH /me`: mọi loại sửa `fullName`; Khách hàng sửa thêm `phone`, `interfaceLocale`, `emailLocale`. Không sửa email (US-506 AC2, US-1204 AC1). Trường không thuộc loại Tài khoản: `400`.
- [x] `PUT /me/password` `{ currentPassword, newPassword }` cho mọi loại (BR-AUTH-03). Sai mật khẩu hiện tại: `400`, không đổi. Tài khoản chưa có mật khẩu (chỉ Google, cần `password_hash` null của Ticket 96): `400`, hướng dẫn dùng quên mật khẩu (US-507 AC3). Thành công: trong một giao dịch khoá Tài khoản, kiểm lại mật khẩu/version/trạng thái, đổi mật khẩu, `session_version += 1`, thu hồi **mọi refresh token cũ**, cấp cặp token mới với version mới cho trình duyệt gọi (BR-AUTH-06). Mọi access token cũ kể cả của trình duyệt này mất hiệu lực; UI tiếp tục đăng nhập bằng cặp mới. Không cần `sessionId` hay ngoại lệ cho token cũ. Gửi cookie mới ở response chỉ sau commit; lỗi phải giữ nguyên mật khẩu và phiên. Cookie refresh có Path `/api/v1/auth` nên không dựa vào việc nó được gửi tới `/api/v1/me/password`.
- [x] `POST /auth/logout-all` tăng `session_version` và thu hồi mọi refresh token trong cùng giao dịch; token access cũ không tiếp tục dùng tới hết TTL. Không cấp phiên mới cho thao tác đăng xuất mọi thiết bị.
- [x] Log lỗi gửi mail (`registration.service.ts`, `password-reset.service.ts`) không chứa địa chỉ email: kiểm object lỗi của mailer, che email trước khi log; ghi kết quả kiểm tra vào `## Kết quả` (rủi ro #5 của [báo cáo Auth 2026-12-10](../../../reports/module/2026-12-10-auth-module-report.md#rủi-ro-và-đề-xuất)).
- [x] `/me/addresses` giữ nguyên, chỉ `CUSTOMER`.
- [x] Gỡ `GET /auth/me`.
- [x] Test e2e: `GET /me` cho ba loại; `PATCH /me` Quản lý shop gửi `phone` thì `400`; đổi mật khẩu cho cả ba loại, cặp token mới của trình duyệt gọi dùng được, access/refresh cũ của cả hai thiết bị đều `401`; sai mật khẩu hoặc Google chưa có mật khẩu không đổi dữ liệu/phiên. Test browser cookie thực tế, không chỉ gán thủ công Cookie trong HTTP test. Test refresh đồng thời với đổi mật khẩu và logout-all không sinh lại phiên version cũ; logout-all làm mọi access/refresh cũ `401`.

**Ngoài phạm vi.** Màn hình (CMS Ticket 15, Storefront Ticket 50 và 82).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện).

**Tiêu chí hoàn tất.**

- [x] Breaking Change (`GET /auth/me` bị gỡ, `/me` đổi phạm vi).
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

- `GET`/`PATCH /me` cho mọi loại Tài khoản ở `user-profile` (`presentation/controllers/me.controller.ts`, `application/my-account.service.ts`). `accountType` là `CUSTOMER`/`STAFF`/`ADMIN`; Tài khoản nội bộ có thêm `role` (cùng giá trị) và `permissions` sắp xếp từ `permissionsOf`; Khách hàng có `phone`, ngôn ngữ, `hasPassword` (`password_hash != null`, không ép theo nguồn gốc hash, Ticket 104) và `googleLinked`, đọc qua `AuthService.signInMethodsOf`. Tài khoản nội bộ gửi trường chỉ Khách hàng có → `400`, không đổi gì. `/me/addresses` tách sang `MeAddressesController`, vẫn chỉ `CUSTOMER`, `operationId` giữ tên cũ.
- `PUT /me/password` ở `auth` (`account-password.controller.ts`, `change-password.service.ts`), throttle 5/phút như login. Kiểm mật khẩu hiện tại và băm ngoài giao dịch; trong giao dịch khoá dòng `users`, kiểm lại `ACTIVE`, version của access token và hash vừa kiểm, đổi mật khẩu, `session_version += 1`, thu hồi mọi refresh token, cấp cặp mới; cookie gửi sau commit. Hai mã lỗi mới (ADR 0025): `current_password_incorrect`, `password_not_set`. Phiên đã đổi version giữa chừng → `401`.
- `POST /auth/logout-all` khoá dòng `users`, tăng `session_version` và thu hồi mọi refresh token trong một giao dịch; không cấp phiên mới.
- Phát hiện khi làm: refresh token bị thu hồi vì đổi mật khẩu/logout-all bị coi là reuse, nên thiết bị cũ tự refresh (trong vòng TTL access token) sẽ thu hồi luôn phiên mới của trình duyệt vừa đổi mật khẩu, trái yêu cầu "cặp token mới dùng được". Đã sửa bằng cột nullable `refresh_tokens.rotated_at` (migration `20261210120000_refresh_token_rotated_at`, thêm cột và backfill `rotated_at = revoked_at` cho token đã thu hồi): reuse chỉ tính cho token đã xoay vòng; token chỉ bị thu hồi trả `401` mà không thu hồi phiên khác. Token thu hồi trước migration không phân biệt được, nên được coi là đã xoay vòng để giữ phát hiện reuse như cũ.
- Log lỗi gửi thư: đã kiểm object lỗi của mailer. `MailService` gọi `transporter.sendMail` và không bọc lỗi; lỗi nodemailer khi người nhận bị từ chối mang địa chỉ trong `message`, `response`, `rejected`/`rejectedErrors` và stack. `sendBestEffort` giờ chỉ log tên lỗi, `code`/`responseCode`, message và các dòng stack đã che mọi đoạn có `@`, không log object lỗi; message của `registration.service.ts` ghi tên luồng, của `password-reset.service.ts` ghi id Tài khoản. Còn lại ngoài phạm vi: dòng log dev `[DEV] Would send … to <email>` của `MailService` khi chưa cấu hình SMTP (chỉ dev/CI, mức `log`).
- Gỡ `GET /auth/me`, `CurrentAccountService`, `MeResponseDto` của auth và `test/shared/auth/auth-me.e2e-spec.ts`; các test khác chuyển sang `GET /me`.
- Test:
  - Unit: `change-password.service.spec.ts`, `my-account.service.spec.ts`, `send-best-effort.util.spec.ts`, thêm ca cho `session.service.spec.ts` (reuse, logout-all) và `signInMethodsOf`. Fake in-memory auth dùng chung ở `src/modules/auth/testing/auth-test-fakes.ts`.
  - E2e `test/shared/auth/me-account.e2e-spec.ts` phủ danh sách test của Phạm vi. Cookie dùng `test/support/browser-cookie-jar.ts`: jar giữ `Set-Cookie` và chỉ gửi cookie tới path khớp `Path` như trình duyệt trên origin https, nên test thấy refresh cookie không được gửi tới `/api/v1/me/password` và cookie mới ở `/api/v1/auth` dùng được. Không chạy trình duyệt thật: agent của supertest bỏ cookie `Secure` qua http.
  - `auth-refresh.e2e-spec.ts` tách reuse (token đã xoay vòng) và token chỉ bị thu hồi.
- Breaking Change: `GET /auth/me` bị gỡ; `GET /me` đổi shape (thêm `accountType`, các trường theo loại) và mở cho mọi loại; `PATCH /me` mở cho Tài khoản nội bộ. OpenAPI đã tạo lại.
- Kiểm: `lint`, `typecheck`, `conventions:check`, `test`, `test:e2e`, `build` đạt.
