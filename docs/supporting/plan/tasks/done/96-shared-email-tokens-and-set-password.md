---
status: done
pr: #251
blocked-by: []
---

# Build shared email tokens and the set-password flow

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Token xác thực và đặt lại đang ở hai bảng; đặt lại chưa tăng `session_version`, bước dùng token nằm ngoài giao dịch đổi mật khẩu. [ADR 0022](../../../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md) yêu cầu một endpoint đặt mật khẩu; [ADR 0026](../../../../canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md) ghi kết quả rà soát 2026-12-09. Ticket này giữ cơ chế dùng chung; đăng ký/consent sang [103](../done/103-signup-activation-and-consent.md), dữ liệu cũ sang [104](../todo/104-legacy-auth-data-conversion.md).

**Phạm vi.**

- [x] Cho phép `users.password_hash` và `phone` null, thêm `UserStatus.PENDING`. Chỉ `ACTIVE` được đăng nhập, refresh hoặc dùng access token; kiểm cả đường JWT, refresh và cấp phiên, không chỉ login. Chưa chuyển dữ liệu cũ trong ticket này.
- [x] Tạo `auth_email_tokens` do `auth` sở hữu: `user_id`, `type` (`activation`, `password_reset`; 97 thêm `invitation`), `token_hash` duy nhất, `expires_at`, `used_at`, `revoked_at`, `created_at`. Chỉ lưu hash; kích hoạt 24 giờ, đặt lại 1 giờ. Tạo mới/thu hồi token cùng loại tuần tự hoá theo Tài khoản, tối đa một token cùng loại còn dùng được kể cả hai request đồng thời.
- [x] `POST /auth/set-password` body `{ token, password, consent?, policyVersion? }`; hai trường cuối tích hợp ở 103 khi kích hoạt Khách hàng thiếu bằng chứng, không bắt buộc với đặt lại/Lời mời. Mật khẩu theo BR-AUTH-03; nhập lại là việc client.
- [x] Băm mật khẩu trước giao dịch, không thay trạng thái token trước khi băm. Một giao dịch: khoá Tài khoản; đọc lại trạng thái/loại và hiệu lực token (chưa dùng, chưa thu hồi, `expires_at > now`); đặt mật khẩu; đánh dấu đã dùng, thu hồi token cùng loại còn lại. `activation` chỉ cho `CUSTOMER PENDING`, chuyển `ACTIVE`, ghi `email_verified_at`; `password_reset` chỉ cho `ACTIVE`, tăng `session_version`, thu hồi mọi refresh token. Cấp phiên với version mới trong cùng giao dịch để không cấp sau một thao tác khoá/đổi email đã hoàn tất. Rollback giữ token chưa dùng, không để lại phiên mới.
- [x] Token sai, đã dùng, quá hạn, bị thu hồi hoặc sai trạng thái/loại Tài khoản: `400`, `code: invalid_link`. Hai lần dùng đồng thời chỉ một request được đổi mật khẩu/cấp phiên.
- [x] Thêm `code` tuỳ chọn vào lỗi nghiệp vụ, `AllExceptionsFilter`, schema lỗi OpenAPI theo [ADR 0025](../../../../canonical/adr/0025-optional-error-code-for-client-branching.md). Ticket này sở hữu hạ tầng cho `invalid_link` và `consent_required`; 103/98 tích hợp nhánh thiếu đồng ý. Lỗi chống dò giữ body và không có `code`. Cập nhật convention lỗi khi triển khai.
- [x] Cơ chế dùng token/thu hồi phiên công khai qua `AuthService`, không để `user-profile` ghi bảng Auth. Refresh, khoá, đổi email, dùng token phải cùng quy tắc khoá Tài khoản; refresh không cấp phiên hợp lệ từ version/trạng thái đã cũ.
- [x] Cung cấp link đặt lại `{FRONTEND_URL|CMS_URL}/set-password?token=…` theo loại Tài khoản; khi triển khai thêm `CMS_URL` vào validate cấu hình/`.env.example`. Ticket 103 chuyển luồng quên mật khẩu sang cơ chế này.
- [x] Giữ bảng/handler xác thực–đặt lại cũ trong PR trung gian chưa triển khai. Ticket 103 chuyển producer/consumer rồi gỡ toàn bộ đường cũ. Không triển khai bản trung gian có hai luồng theo [README](../../README.md#thứ-tự-thực-hiện).
- [x] Unit/integration: link một lần/thay link/biên hết hạn; hai lần dùng chỉ một thành công; hai lần phát hành chỉ link cuối hiệu lực; rollback không đốt link. E2e: reset thu hồi access và refresh cũ, phiên mới dùng được; `PENDING`/`DISABLED` không refresh/dùng access token. Giữ hoặc chuyển coverage chống dùng lại reset token hiện có.
- [x] Cập nhật mục tiêu/hiện trạng Auth, bảo mật, database và cấu hình đúng phần đã triển khai; không đánh dấu cả ADR 0022 đã xong.

**Ngoài phạm vi.** Đăng ký/consent, chuyển producer email và gỡ route/bảng cũ (103); dữ liệu cũ (104); Lời mời/Lần khoá (97); Google (98); đổi mật khẩu khi đăng nhập/đăng xuất mọi thiết bị (100).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện). Đây là nền cho 103/97, chưa phải bản phát hành Auth hoàn chỉnh.

**Tiêu chí hoàn tất.**

- [x] OpenAPI có `set-password`, `invalid_link`, trường lỗi `code` tuỳ chọn; PR nền tảng chưa gỡ route cũ.
- [x] Không mất dữ liệu cũ; migration chỉ mở rộng mô hình và thêm bảng mới.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt khi triển khai.

## Kế hoạch

- Schema: `password_hash`, `phone` nullable; `UserStatus.PENDING`; bảng `auth_email_tokens` (`type` enum `ACTIVATION`, `PASSWORD_RESET`). Partial unique index `(user_id, type) WHERE used_at IS NULL AND revoked_at IS NULL` chặn hai token cùng loại còn dùng được ở mức DB; phát hành khoá dòng `users` trước khi thu hồi/tạo.
- `EmailTokenService.issueSetPasswordLink`: khoá Tài khoản, thu hồi token cùng loại, tạo token mới, trả link `{FRONTEND_URL|CMS_URL}/set-password?token=…` theo loại Tài khoản. `AuthService` công khai cơ chế này cho module khác (97).
- `SetPasswordService`: băm trước giao dịch; trong giao dịch tìm token, khoá Tài khoản, đọc lại token, kiểm hiệu lực và loại/trạng thái, đánh dấu đã dùng, đổi mật khẩu, cấp phiên. `PASSWORD_RESET` tăng `session_version`, thu hồi refresh token, ghi `email_verified_at` nếu còn trống (ADR 0022: đặt mật khẩu qua link coi như email đã xác thực).
- `POST /auth/set-password` `{ token, password }` trả như login (access token + cookie refresh). `consent?`/`policyVersion?` để 103 thêm khi tích hợp.
- `code` tuỳ chọn trên `BusinessError`, `AllExceptionsFilter`, `ErrorResponseDto` (ADR 0025).
- Chỉ `ACTIVE`: login (kể cả hash null), refresh (giao dịch, khoá Tài khoản, đọc lại trạng thái trước khi cấp), JWT strategy.
- Test: unit cho luật token/trạng thái; e2e cho reset thu hồi phiên cũ, dùng một lần, thay link, hết hạn, đồng thời, rollback, `PENDING`/`DISABLED` không refresh/dùng access token.

## Kết quả

- Migration `20261209120000_auth_email_tokens`: `users.password_hash`, `users.phone` nullable, `UserStatus.PENDING`, bảng `auth_email_tokens` (`ACTIVATION` 24 giờ, `PASSWORD_RESET` 1 giờ, chỉ hash) và partial unique index `auth_email_tokens_one_usable_per_type`. Không đổi dữ liệu cũ; bảng/route xác thực–đặt lại cũ giữ tới 103.
- `AuthService.issueSetPasswordLink` (`services/email-link/email-link.service.ts`): khoá dòng `users`, thu hồi token cùng loại, tạo token mới, trả link `{FRONTEND_URL|CMS_URL}/set-password?token=…`. `CMS_URL` có validate `@IsUrl` và trong `.env.example`.
- `POST /auth/set-password` `{ token, password }` (`services/email-link/set-password.service.ts`): băm trước giao dịch; một giao dịch khoá Tài khoản, đọc lại token, kiểm hiệu lực và loại/trạng thái, đánh dấu đã dùng, đặt mật khẩu, cấp phiên như login. Đặt lại tăng `session_version`, thu hồi refresh token và ghi `email_verified_at` nếu còn trống. `consent`/`policyVersion` để 103 thêm (hiện gửi hai trường này nhận `400` vì `forbidNonWhitelisted`).
- `code` tuỳ chọn trên `BusinessError`, `AllExceptionsFilter`, `ErrorResponseDto` (`ERROR_CODES`: `invalid_link`, `consent_required`).
- Chỉ `ACTIVE`: login (hash null → lỗi chung), refresh (giao dịch khoá dòng `users`, thu hồi khi reuse nằm ngoài giao dịch), `JwtStrategy`.
- Test: unit `set-password.service.spec.ts`, `email-link.service.spec.ts`, `email-token.model.spec.ts` (biên hết hạn), `session.service.spec.ts`, `jwt.strategy.spec.ts`; e2e `auth-set-password.e2e-spec.ts` (13 test, gồm dùng/phát hành đồng thời và rollback). Kiểm tra: lint, typecheck, unit 666, e2e 324 đạt (+8 skip sẵn có), build.
- Docs: `modules/auth.md` §10, `05-auth-security.md` §9, ADR 0026 (trạng thái), 03-api §4, 11-database, 12-configuration, error-logging §2, ADR 0025 `implementation: partial`.
