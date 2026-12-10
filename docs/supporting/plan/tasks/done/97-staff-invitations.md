---
status: done
pr: #265
blocked-by: [94-two-fixed-roles, 96-shared-email-tokens-and-set-password]
---

# Invite Staff by email instead of setting their password

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Admin tạo Quản lý shop kèm mật khẩu ban đầu (`CreateStaffDto.password`), nên Admin biết mật khẩu của người khác; chưa sửa được email Quản lý shop. US-1001 và US-1201 đổi sang **Lời mời**: Admin chỉ nhập email, người được mời tự đặt mật khẩu. Luồng và trạng thái: [business/07 §2.2, §2.3, §3.3](../../../../canonical/business/07-identity-access.md). API: [architecture/modules/user-profile.md §4.4](../../../../canonical/architecture/modules/user-profile.md#44-chỉ-back-office-chỉ-admin-7).

**Phạm vi.**

- [x] `POST /admin/staff` body chỉ `{ email }`. Email đã thuộc bất kỳ Tài khoản nào: `409` "Email đã được sử dụng" (ngoại lệ duy nhất của BR-AUTH-01). Tạo Tài khoản `STAFF` `PENDING`, không có mật khẩu, họ tên để trống, rồi gửi Lời mời (token loại `invitation`, 24 giờ, của Ticket 96). Thư tiếng Việt, link `{CMS_URL}/set-password?token=…`.
- [x] Lời mời có trạng thái Đang chờ, Đã chấp nhận, Hết hạn. Không có bảng `invitations` riêng: trạng thái suy ra từ dòng token loại `invitation` mới nhất trong bảng token của Ticket 96 (`used_at` có: Đã chấp nhận; `revoked_at` có hoặc quá `expires_at`: Hết hạn; còn lại: Đang chờ). Hết hạn khi quá 24 giờ, khi gửi lại, khi đổi email, khi vô hiệu hoá (đặt `revoked_at`).
- [x] `POST /auth/set-password` với token `invitation`: chỉ `STAFF PENDING`, một giao dịch dùng token, đặt mật khẩu, xác thực email, chuyển `ACTIVE`, Lời mời Đã chấp nhận và cấp phiên back-office với version hiện tại. Không yêu cầu consent của Khách hàng. Link bị vô hiệu hoá/đổi email không dùng được; dùng quy tắc khoá Tài khoản của 96.
- [x] `POST /admin/staff/:id/invitations`: chỉ Tài khoản `PENDING`; Lời mời cũ hết hạn, gửi Lời mời mới.
- [x] `PATCH /admin/staff/:id` `{ fullName?, email? }`. Đổi email: email mới chưa thuộc Tài khoản nào (`409` nếu có); một transaction gồm đổi email, xoá mật khẩu, `PENDING`, `session_version += 1`, thu hồi refresh token, Lời mời cũ hết hạn, ghi audit; rồi gửi Lời mời mới tới email mới (US-1001 AC5).
- [x] Bảng **Lần khoá** do `auth` sở hữu (vì `auth` sở hữu Trạng thái Tài khoản): `user_id`, `disabled_by`, `disabled_at`, `reason` (null được), chỉ thêm, không sửa. `AuthService.disableAccount({ accountId, actorId, reason? })` trong một transaction đặt `DISABLED`, `session_version += 1`, thu hồi refresh token và mọi token email còn hạn, ghi một Lần khoá. Ticket 101 dùng lại hàm này và bắt buộc `reason` cho Khách hàng.
- [x] `POST /admin/staff/:id/disable` `{ reason? }`: gọi `disableAccount`; thu hồi mọi phiên ngay, Lời mời đang chờ hết hạn. `POST /admin/staff/:id/enable`: có mật khẩu thì `ACTIVE`, chưa có thì `PENDING` (Admin gửi lại Lời mời).
- [x] `GET /admin/staff` và `GET /admin/staff/:id` trả thêm trạng thái Lời mời gần nhất và thời điểm hết hạn; `fullName` có thể null.
- [x] Không thao tác nào áp lên Tài khoản Admin hoặc Khách hàng; trả `404`.
- [x] Mọi thao tác ghi có audit **trong cùng giao dịch** với thay đổi của Auth, Hồ sơ và Lần khoá; `user-profile` mở giao dịch, gọi `AuthService`, ghi audit qua port hiện có. Gửi thư sau commit. Lỗi audit rollback cả thay đổi, không để Tài khoản bị đổi mà thiếu dấu vết.
- [x] Cho phép `fullName=null` xuyên suốt schema, Account model, kết quả/DTO đăng nhập và response Staff; không chỉ sửa danh sách Staff. Bỏ giả định chuỗi không null ở mapper; Khách hàng mới vẫn bắt buộc họ tên theo 103.
- [x] Staff cũ chưa có lịch sử Lời mời trả trạng thái/thời điểm Lời mời là null, không suy đoán Đã chấp nhận từ mật khẩu hoặc tạo Lời mời giả. Tài khoản đã ở trạng thái đích khi disable/enable giữ hành vi idempotent hiện tại, không ghi thêm Lần khoá/audit; thao tác trên Admin/Khách hàng trả `404` như bộ lọc Staff hiện có.
- [x] Test e2e: mời → đặt mật khẩu → đăng nhập back-office; mời email đã dùng (kể cả Khách hàng) `409`; gửi lại làm link cũ `400`; đổi email làm phiên cũ `401` và gửi Lời mời mới; vô hiệu hoá làm Lời mời đang chờ không dùng được; bật lại hai nhánh; Staff cũ không có Lời mời; đăng nhập với `fullName=null`; rollback audit. Test đồng thời: đổi email/khoá với dùng Lời mời, reset hoặc refresh; sau thao tác khoá/đổi email hoàn tất không còn token/phiên cũ hợp lệ.
- [x] Sửa `architecture/modules/user-profile.md` §6, `auth.md` §10; `11-database.md` thêm bảng Lần khoá.

**Ngoài phạm vi.** Màn hình CMS (CMS Ticket 13, 14). Họ tên Quản lý shop: người được mời tự sửa qua `PATCH /me` (Ticket 100) hoặc Admin sửa qua `PATCH /admin/staff/:id`; `set-password` không nhận họ tên, back-office hiện email khi họ tên trống (business/07 §3.3).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện).

**Tiêu chí hoàn tất.**

- [x] OpenAPI: `POST /admin/staff` đổi body, thêm `/admin/staff/{id}/invitations`, `PATCH` nhận `email`. Breaking Change.
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

Làm theo Phạm vi trong một PR.

- Migration `20261210100000_staff_invitations`: thêm `INVITATION` vào `AuthEmailTokenType`, `users.full_name` bỏ `NOT NULL`, tạo bảng `account_disablements` (Auth sở hữu, chỉ thêm; IX `(user_id, disabled_at DESC)`). Không đổi dữ liệu cũ.
- `auth`: `AccountLifecycleService` (`services/account/`) với `createInvitedStaff`, `changeStaffEmail`, `disableAccount`, `enableAccount`, `invitationsOf`, `deliverInvitation`; `AuthService` chỉ chuyển tiếp. Đã gỡ `createStaffAccount` và `changeStatus`. Token `INVITATION` 24 giờ chỉ cho `STAFF PENDING`; `set-password` với Lời mời chuyển `ACTIVE`, không hỏi consent. Trạng thái Lời mời suy ra từ token `INVITATION` mới nhất (`models/invitation.model.ts`).
- `user-profile`: `StaffInvitationService` (mời, gửi lại), `StaffStatusService` (khoá, mở), `StaffAccountService` (đọc, `PATCH { fullName?, email? }`). Mỗi thao tác ghi khoá dòng Staff, gọi `AuthService` và ghi audit trong cùng giao dịch; thư Lời mời gửi sau commit. Response Staff thêm `invitationStatus`, `invitationExpiresAt`; `fullName` null được, kể cả kết quả đăng nhập, `GET /auth/me` và hồ sơ Khách hàng.
- Quyết định khi làm: đổi email của Staff đang `DISABLED` giữ `DISABLED` (xoá mật khẩu, thu hồi phiên và link, không gửi Lời mời); Admin bật lại (→ `PENDING`) rồi gửi lại Lời mời. Bật lại không tự gửi Lời mời (US-1001 AC6: Admin gửi lại). Chủ dự án chốt cách này ngày 2026-12-10; đã ghi vào US-1001 AC5 và `business/07` §2.2.
- Tài liệu: OpenAPI (Breaking Change: body `POST /admin/staff`, route `/admin/staff/{id}/invitations`, `PATCH` nhận `email`, `POST .../disable` nhận `reason`), `architecture/modules/user-profile.md` §5.1 và §6, `auth.md` §10, `11-database.md` (bảng Lần khoá, sơ đồ Identity).
- Kiểm: unit cho `AccountLifecycleService`, `invitation.model`, ba service Staff và nhánh Lời mời của `set-password`; e2e `test/admin/user-profile/admin-staff.e2e-spec.ts` phủ đủ danh sách test của Phạm vi, gồm khoá chạy đua với dùng Lời mời và đổi email chạy đua với refresh. `lint`, `typecheck`, `test`, `test:e2e` đạt.
- Review phát hiện quên mật khẩu đọc trạng thái trước khi khoá, nên khoá hoặc đổi email chạy song song có thể để lại link đặt lại cũ. Link đó sống lại khi Tài khoản Hoạt động trở lại, kể cả link tới email cũ sau khi chủ email mới chấp nhận Lời mời. Đã sửa: `EmailLinkService.tryIssueSetPasswordLink` kiểm lại, dưới khoá, loại link với trạng thái và email với email caller đã đọc; khác thì không phát gì, nên thư không đi tới email cũ. Quên mật khẩu và gửi lại Link kích hoạt dùng hàm này nên phản hồi không đổi; `issueSetPasswordLink` báo lỗi. Có unit test cho nhánh này. E2e chạy quên mật khẩu song song với khoá và với đổi email, rồi kiểm điều luôn đúng dù bên nào thắng: mọi link đặt lại đã gửi đều bị từ chối và không còn token đặt lại nào dùng được.
- Bật lại Tài khoản: Google chỉ tính là cách đăng nhập với Khách hàng, vì Tài khoản nội bộ không đăng nhập Google được.
- e2e đồng thời đã có: khoá với chấp nhận Lời mời, đổi email với chấp nhận Lời mời, khoá với refresh, đổi email với refresh.
- e2e thêm sau review: audit lỗi thì đổi email, khoá và bật lại đều rollback (không đổi DB, không gửi thư); đổi email của Tài khoản Vô hiệu hoá giữ Vô hiệu hoá, không gửi Lời mời, rồi bật lại và gửi lại Lời mời thì đăng nhập được.
- Fake in-memory dùng chung cho ba spec Staff nằm ở `user-profile/application/testing/staff-test-fakes.ts`.
