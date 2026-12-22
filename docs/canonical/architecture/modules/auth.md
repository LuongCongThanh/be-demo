# Module `auth`

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../01-system.md`](../01-system.md). Nguồn nghiệp vụ: [business/02](../../business/02-actors-permissions.md), [business/07](../../business/07-identity-access.md), [business/03](../../business/03-user-stories.md) E5. Bảo mật: [../05-auth-security.md](../05-auth-security.md). Tách từ module `identity` cũ cùng với [`user-profile`](./user-profile.md): [ADR 0023](../../adr/0023-split-identity-into-auth-and-user-profile.md).

> **Phân biệt thiết kế mục tiêu và hiện trạng:** §§1–9 ghi thiết kế mục tiêu; chúng không khẳng định các luồng đã được triển khai. Chỗ code hiện tại còn khác nằm ở §10 (danh sách duy nhất cho phần xác thực và Vai trò).

> **Đã có thiết kế mới hơn:** [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) và [business/07](../../business/07-identity-access.md), [../05-auth-security.md](../05-auth-security.md) §3 (hai Vai trò cố định, Link kích hoạt, Lời mời, không khoá đăng nhập, một endpoint đổi mật khẩu). Chỗ nào §§1–9 mâu thuẫn với chúng thì ADR 0022 thắng.

## 1. Trách nhiệm (thiết kế mục tiêu)

- Xác thực và phân quyền cho **cả storefront lẫn back-office** bằng một bộ API `/auth/*` dùng chung; hai bề mặt chỉ khác header `X-Client-Surface` và token.
- Sở hữu: các cột đăng nhập của `users` (email, mật khẩu, `google_subject`, Trạng thái Tài khoản, `session_version`, loại Tài khoản), Phiên đăng nhập (refresh token), token gửi qua email (Link kích hoạt, Lời mời, đặt lại mật khẩu), Vai trò và Quyền.
- Không sở hữu: Hồ sơ (họ tên, số điện thoại, ngôn ngữ), sổ địa chỉ và việc Admin quản lý Tài khoản. Các phần đó thuộc [`user-profile`](./user-profile.md), module này gọi sang `auth` qua `AuthService` mỗi khi cần tạo Tài khoản, đổi Trạng thái hay thu hồi phiên ([ADR 0023](../../adr/0023-split-identity-into-auth-and-user-profile.md)).
- Quy tắc: mỗi email thuộc **một** Tài khoản (không phân biệt hoa thường); Tài khoản nội bộ có đúng một Vai trò `staff` hoặc `admin` và không dùng được storefront ([ADR 0005](../../adr/0005-four-actor-authorization-model.md)).
- Không sở hữu dữ liệu Đơn hàng hoặc audit log (`administration`).

## 2. Mô hình (thiết kế mục tiêu)

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.1](../11-database.md#41-identity).

- `users` — chỉ các cột đăng nhập nêu ở §1; cột hồ sơ thuộc `user-profile`
- `refresh_tokens` — Phiên đăng nhập, xoay vòng
- `auth_email_tokens` — token một lần gửi qua email, loại activation/password_reset/invitation (96/97); `password_reset_tokens` và `email_verification_tokens` cũ đã gỡ ở Ticket 103
- Không có bảng Vai trò: `roles`, `role_permissions`, `user_roles` đã bỏ theo [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) (migration `20261209100000_drop_custom_roles`, Ticket 94); Vai trò là `users.role`

`audit_logs` thuộc `administration`; `auth` ghi vào qua port `AuditLog`.

## 3. Interface cho module khác (thiết kế mục tiêu)

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                   | Dùng bởi                          |
| --------------------------------------------------------------------- | --------------------------------- |
| `AuthModule` export `PassportModule` (strategy `jwt`)                 | Guard `@Authorize` của mọi module |
| `AuthService.createStaffAccount`, `AuthService.changeStatus`          | `user-profile` (§10)              |
| Các hàm ngoài `AuthService` là hợp đồng mục tiêu, chưa có trong code. |

Bằng chứng đồng ý thuộc `compliance`, không thuộc Auth. Auth dùng Port đọc/ghi bằng chứng; adapter do compliance sở hữu được ghép tại composition root, nhập vào transaction đang mở. Đây là ngoại lệ phụ thuộc có giới hạn ở [ADR 0026](../../adr/0026-auth-legacy-consent-and-coordinated-release.md), không import ngược Nest module. 103 triển khai đăng ký/kích hoạt; 98 dùng lại cho Google. Checkout không xin đồng ý mới (ADR 0027); Ticket 112 dùng cơ chế này cho lựa chọn marketing trong tài khoản.

## 4. API (thiết kế mục tiêu)

Theo [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) và use-case ở [business/07](../../business/07-identity-access.md). Mọi path có tiền tố `/api/v1`. Module này có **10 API**: 7 dùng chung, 3 chỉ storefront. 13 API còn lại của bộ Tài khoản (`GET`/`PATCH /me`, `/admin/staff/*`, `/admin/customers/*`) ở [user-profile.md §4](./user-profile.md#4-api-thiết-kế-mục-tiêu).

- `/auth/*`: mở và đóng Phiên đăng nhập, và các luồng bằng token gửi qua email. Không cần đăng nhập, trừ `logout`, `logout-all`.
- `PUT /me/password`: path thuộc nhóm `/me` nhưng là việc của `auth` vì đổi mật khẩu và thu hồi phiên.
- Controller của các route dùng chung nằm ở `api/controllers/`, không ở `storefront/` ([ADR 0024](../../adr/0024-plain-names-for-module-layer-folders.md)).

### 4.1. Header `X-Client-Surface`

Storefront và CMS gắn header này vào **mọi** request trong API client dùng chung của mình: `storefront` hoặc `backoffice`. Chỉ `POST /auth/login` và `POST /auth/google` đọc nó (BR-AUTH-08); các API khác bỏ qua.

- Thiếu header hoặc giá trị lạ: `400` (lỗi của client, không phải lỗi đăng nhập).
- Loại Tài khoản không khớp header: cùng lỗi `401` với sai mật khẩu.
- Gửi sai header không vượt quyền được, vì nó chỉ thu hẹp loại Tài khoản được nhận.
- Không đoán bề mặt từ `Origin`: hỏng khi gọi từ server Next.js, Swagger, test, và khi hai app chung domain.

### 4.2. Dùng chung mọi loại Tài khoản (7)

| Method | Path                    | Auth                         | Use-case                | Ghi chú                                                                                                                                                                                                                                                                                                                                                   |
| ------ | ----------------------- | ---------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/auth/login`           | —, header `X-Client-Surface` | US-502, US-1202         | Body `{ email, password }`. Không khoá Tài khoản; chỉ rate limit (BR-AUTH-07)                                                                                                                                                                                                                                                                             |
| `POST` | `/auth/forgot-password` | —                            | US-503, US-1203         | Luôn cùng một phản hồi. Server chọn link storefront (`FRONTEND_URL`) hay CMS (`CMS_URL`) theo loại Tài khoản                                                                                                                                                                                                                                              |
| `POST` | `/auth/set-password`    | —                            | US-501, US-1201, US-503 | Body `{ token, password, consent? }`. Kích hoạt Khách hàng thiếu bằng chứng cần `consent=true` sau khi kiểm link (103); chưa đồng ý không dùng token. Một endpoint cho Link kích hoạt, Lời mời và link đặt lại; server tra loại token để chạy đúng hiệu ứng. Token chỉ được kiểm ở đây, không có API kiểm token riêng. Thành công thì cấp phiên như login |
| `POST` | `/auth/refresh`         | cookie refresh               | —                       | Xoay vòng refresh token (BR-AUTH-05)                                                                                                                                                                                                                                                                                                                      |
| `POST` | `/auth/logout`          | Đăng nhập                    | US-508, US-1205         | Thu hồi phiên của thiết bị này                                                                                                                                                                                                                                                                                                                            |
| `POST` | `/auth/logout-all`      | Đăng nhập                    | US-508, US-1205         | Tăng `session_version` và thu hồi mọi refresh token trong một giao dịch: mọi access/refresh token cũ `401` ngay. Không cấp phiên mới (BR-AUTH-06)                                                                                                                                                                                                         |
| `PUT`  | `/me/password`          | Đăng nhập                    | US-507, US-1204         | Body `{ currentPassword, newPassword }`. Thu hồi mọi phiên, trả cặp token mới cho trình duyệt gọi (BR-AUTH-06). Sai mật khẩu hiện tại: `400 code: current_password_incorrect`; chưa có mật khẩu: `400 code: password_not_set`                                                                                                                             |

### 4.3. Chỉ storefront (3)

| Method | Path                      | Auth                         | Use-case | Ghi chú                                                                                                                                                                                                                                                                                                            |
| ------ | ------------------------- | ---------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST` | `/auth/register`          | —                            | US-501   | Body `{ email, fullName, consent, locale, marketingConsent? }`; `locale` (`vi`/`en`) là ngôn ngữ storefront, thành ngôn ngữ email (BR-AUTH-10); `marketingConsent` là lựa chọn email marketing riêng (CMP-03). Luôn cùng một phản hồi (BR-AUTH-01)                                                                 |
| `POST` | `/auth/resend-activation` | —                            | US-501   | Body `{ email }`. Luôn cùng một phản hồi                                                                                                                                                                                                                                                                           |
| `POST` | `/auth/google`            | —, header `X-Client-Surface` | US-502   | Body `{ idToken, consent?, locale?, marketingConsent? }`; `consent=true` bắt buộc khi tạo mới hoặc kích hoạt `PENDING` thiếu bằng chứng, sau khi xác minh Google; `locale` dùng khi tạo Tài khoản (BR-AUTH-10); `marketingConsent` ghi khi Tài khoản chưa có lựa chọn (CMP-03). Header `backoffice` thì bị từ chối |

### 4.4. Chỉ back-office

Không có route back-office nào trong thiết kế mục tiêu. Admin quản lý Quản lý shop và Khách hàng ở [user-profile.md §4.4, §4.6](./user-profile.md#4-api-thiết-kế-mục-tiêu).

### 4.5. Gỡ bỏ so với code hiện tại (Breaking Change)

| Route cũ                                                                                             | Thay bằng                      |
| ---------------------------------------------------------------------------------------------------- | ------------------------------ |
| `POST /auth/verify-email`                                                                            | `POST /auth/set-password`      |
| `POST /auth/resend-verification`                                                                     | `POST /auth/resend-activation` |
| `POST /auth/reset-password`                                                                          | `POST /auth/set-password`      |
| `GET /auth/me`                                                                                       | `GET /me` (`user-profile`)     |
| 9 route Vai trò: `/admin/permissions`, `/admin/roles*`, `/admin/internal-accounts/:accountId/roles*` | Đã gỡ, không thay (Ticket 94)  |

Ba route đầu đã gỡ ở Ticket 103; `GET /auth/me` đã gỡ ở Ticket 100.

Theo [Contract Version](../../../agents/git-flow.md#contract-version), Breaking Change tăng số minor; CMS và Storefront là client bên ngoài, tự cập nhật bản pin của họ. Bản triển khai cuối không giữ route cũ song song, không tạo `/v2`. [ADR 0026](../../adr/0026-auth-legacy-consent-and-coordinated-release.md) cho PR trung gian chưa triển khai giữ handler/bảng cũ tới khi 103 chuyển producer/consumer và gỡ hết; chỉ triển khai khi chủ các client bên ngoài (CMS, Storefront) báo sẵn sàng.

## 5. Luồng mục tiêu (chưa đồng nghĩa đã triển khai)

### 5.1. Đăng ký và xác thực email (mục tiêu)

Ticket 103: đăng ký tạo Khách hàng `PENDING` không mật khẩu, lưu đồng ý (phiên bản đang hiệu lực), tạo Link kích hoạt. Dùng link: kiểm token/trạng thái rồi thu đồng ý còn thiếu (BR-AUTH-11); trong cùng giao dịch ghi bằng chứng, đặt mật khẩu, xác thực email, kích hoạt, dùng token và cấp phiên. Thiếu `consent=true`: `400 consent_required`, giữ link chưa dùng. Không còn điểm gọi gắn đơn vãng lai cho Ticket 30 (ADR 0027); outbox `identity.email-verified` là cơ chế tích hợp mục tiêu, chưa khẳng định đã có code. Chuyển dữ liệu cũ ở 104 giữ mật khẩu Google không rõ nguồn gốc, không suy đoán bằng timestamp (ADR 0026).

### 5.2. Đăng nhập Google

Adapter Google dùng Authorization Code + PKCE; server đổi code lấy ID token và xác minh `aud`, `iss`, chữ ký, `email_verified`. Liên kết theo email theo US-502; email của Tài khoản nội bộ bị từ chối. Google xác thực email cho Tài khoản; không gắn Đơn hàng lịch sử chưa gắn Tài khoản theo BR-ORD-08 và ADR 0027.

Sau khi xác minh Google: chưa có Tài khoản hoặc `PENDING` thiếu bằng chứng (BR-AUTH-11) thì thu `consent=true`; chưa đủ trả `400 consent_required`, không liên kết/kích hoạt/cấp phiên. Đủ thì một giao dịch ghi bằng chứng, tạo mới hoặc kích hoạt, xác thực email, thu hồi Link kích hoạt và cấp phiên. Google mới có `password_hash=null`; không xoá mật khẩu khi liên kết Tài khoản đã có. Subject khác bị từ chối cả ở `ACTIVE` và `PENDING`; nội bộ/`DISABLED` nhận lỗi chung.

Ticket 98 (`services/login/google-login.service.ts`): lỗi Google, Tài khoản nội bộ/`DISABLED` và subject khác trả `401` không có `code`, luôn trước `consent_required`. Nhánh Tài khoản đã có khoá dòng `users` rồi kiểm lại loại, trạng thái, subject và bằng chứng trước khi ghi; phiên cấp từ bản ghi vừa ghi. Google và đăng ký đồng thời cùng email: request thua đụng unique `email`/`google_subject`, đọc lại và áp quy tắc của Tài khoản đã có. Khách hàng `ACTIVE` chưa xác thực email (dữ liệu cũ chờ 104) vẫn nhận `401 Email is not verified`.

### 5.3. Đổi Trạng thái Tài khoản (mục tiêu)

`AuthService.changeStatus` chạy trong giao dịch của caller (`user-profile`, đã khoá dòng `users`). Vô hiệu hoá: `status=disabled`, `session_version += 1`, thu hồi mọi refresh token. Guard so `session_version` trong access token với giá trị hiện tại ở mỗi request ([05-auth-security](../05-auth-security.md) §5) → phiên cũ mất hiệu lực ngay. Đổi/đặt lại mật khẩu cũng tăng `session_version`. Audit của thao tác back-office do `user-profile` ghi.

### 5.4. Vai trò và Quyền (đã triển khai, Ticket 94)

Theo [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md): hai Vai trò cố định, Vai trò của Tài khoản nội bộ chính là `AccountType` (`ADMIN` hoặc `STAFF`). Bảng Vai trò → Quyền là hằng số trong `src/security/contracts/role-permissions.ts`, cạnh enum `Permission`: `ADMIN_PERMISSIONS` là toàn bộ enum, `STAFF_PERMISSIONS` theo ma trận [business/02 §3.2](../../business/02-actors-permissions.md), `CUSTOMER` không có Quyền nào; `permissionsOf(accountType)` trả bảng này.

- `PermissionsGuard` tính Quyền từ claim `role` (loại Tài khoản) ở mỗi request qua `permissionsOf`, không đọc DB và không đọc Quyền trong token. Đổi ma trận có hiệu lực ngay khi phát hành, không chờ token cũ hết hạn.
- Access token chỉ mang `sub`, `email`, `role`, `sessionVersion`; không có claim `permissions` hay `roles`. Token kiểu cũ còn claim `permissions` vẫn dùng được tới khi hết hạn, nhưng claim đó bị bỏ qua.
- Client đọc Quyền từ `GET /me` (`user-profile`, Ticket 100), không decode JWT: Tài khoản nội bộ nhận `role` (`ADMIN`/`STAFF`) và `permissions` tính từ cùng hằng số; Khách hàng không có hai trường này. Không còn mảng `roles`.
- Không có route tạo, sửa, xoá hay gán Vai trò. Thêm Quyền mới: thêm giá trị enum (Admin tự có) và thêm vào `STAFF_PERMISSIONS` nếu ma trận cho Quản lý shop; test `role-permissions.spec.ts` kiểm từng dòng "—" của Quản lý shop.
- Admin duy nhất dựa trên `AccountType`: `AuthService.changeStatus` từ chối vô hiệu hoá Tài khoản `ADMIN` (`409`); khi đã có Tài khoản `ADMIN` khác email, seed bỏ qua ở production và chuyển Admin đó sang email bootstrap ở môi trường khác ([ADR 0031](../../adr/0031-dev-seed-moves-admin-to-bootstrap-email.md)).

### 5.5. Tạo Admin (mục tiêu)

Không có endpoint HTTP hay CLI. Admin được tạo một lần bằng seed: `npm run db:seed` đọc `ADMIN_BOOTSTRAP_EMAIL` và `ADMIN_BOOTSTRAP_PASSWORD`, băm mật khẩu bằng argon2, tạo Tài khoản `ADMIN` đã xác thực email; Vai trò/Quyền suy ra từ `AccountType`, seed không tạo Vai trò nào (Ticket 94). Chạy lại an toàn: Admin đã đúng email thì giữ nguyên, không ghi đè mật khẩu. Đã có Admin khác email: production bỏ qua; môi trường khác (`NODE_ENV` khác `production`) đổi email Admin đó sang `ADMIN_BOOTSTRAP_EMAIL`, đặt lại mật khẩu, tăng `sessionVersion` và thu hồi refresh token. Email bootstrap đã thuộc Tài khoản không phải Admin thì seed dừng với lỗi, không nâng Tài khoản đó lên Admin ([ADR 0031](../../adr/0031-dev-seed-moves-admin-to-bootstrap-email.md)). Hệ thống luôn có đúng một Admin.

## 6. Sự kiện mục tiêu

| Phát                                                                                                    | Nghe |
| ------------------------------------------------------------------------------------------------------- | ---- |
| `identity.email-verification-requested`, `identity.password-reset-requested`, `identity.email-verified` | —    |

## 7. Job mục tiêu

| Job               | Tần suất | Hành vi                                                                                                                 |
| ----------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| Dọn token hết hạn | Mỗi ngày | Dọn refresh token hết hạn/đã dùng; không xoá lịch sử `auth_email_tokens` theo job cũ vì cần trạng thái Lời mời (103/97) |

## 8. Bao phủ mục tiêu

US-501–503, US-507, US-508, US-1201–1205; business/02 §1–2, §4; ADR 0005, ADR 0022, ADR 0027.

## 9. Câu hỏi mở của thiết kế mục tiêu

- Refresh có hạn 7 ngày không dùng theo BR-AUTH-05; access TTL là cấu hình kỹ thuật. Không coi đề xuất refresh 30 ngày cũ là yêu cầu còn mở.
- Quy trình thu lại đồng ý khi đổi chính sách nằm ngoài 103; đợt này chỉ bù bằng chứng thiếu (ADR 0026).

## 10. Hiện trạng triển khai (as-built)

Code ở `src/modules/auth/` (tên thư mục theo ADR 0024: `api/`, `services/`, `models/`, `data/`; không còn `admin/` từ Ticket 94). `AuthModule` export `PassportModule` và `AuthService` (`services/auth.service.ts`), class công khai duy nhất, chỉ `user-profile` dùng. Nó chuyển tiếp tới `EmailLinkService` (`issueSetPasswordLink`) và `AccountLifecycleService` (`services/account/account-lifecycle.service.ts`, Ticket 97): `createInvitedStaff` (Tài khoản `STAFF` `PENDING`, không mật khẩu, họ tên, số điện thoại; email đã thuộc bất kỳ Tài khoản nào → `409`), `changeStaffEmail` (đổi email, xoá mật khẩu và `email_verified_at`, `PENDING` hoặc giữ `DISABLED`, tăng `session_version`, thu hồi refresh token và mọi token email còn dùng được), `disableAccount({ accountId, actorId, reason? })` (từ chối Tài khoản `ADMIN`; đặt `DISABLED`, tăng `session_version`, thu hồi refresh token và token email, ghi một dòng `account_disablements`), `enableAccount` (có mật khẩu hoặc `google_subject` thì `ACTIVE`, không thì `PENDING`), `invitationsOf` (trạng thái Lời mời từ token `INVITATION` mới nhất) và `deliverInvitation` (gửi thư sau commit, lỗi chỉ log). Mọi hàm ghi tham gia giao dịch của caller; audit do `user-profile` ghi.

Vai trò và Quyền chạy theo §5.4 (Ticket 94): hai Vai trò cố định tính từ `AccountType`, Quyền là hằng số trong code, access token không mang Quyền, `GET /me` trả `role` và `permissions` cho Tài khoản nội bộ. Ba bảng Vai trò và 9 route Vai trò đã gỡ (migration `20261209100000_drop_custom_roles`).

Đăng nhập không khoá Tài khoản sau nhiều lần sai mật khẩu (BR-AUTH-07): sai bao nhiêu lần cũng chỉ nhận `401` lỗi chung, chống dò mật khẩu chỉ bằng rate limit theo IP của `POST /auth/login` ([05-auth-security.md §7](../05-auth-security.md#7-rate-limiting-webhook-secret-dữ-liệu-cá-nhân)). Bảng `users` không còn cột đếm/khoá đăng nhập (migration `20261209090000_drop_login_lockout`, Ticket 95).

Header `X-Client-Surface` chạy theo §4.1 (Ticket 99): `POST /auth/login` và `POST /auth/google` đọc nó qua `api/decorators/client-surface.decorator.ts`; thiếu hoặc giá trị lạ (phân biệt hoa thường) → `400`. Quy tắc bề mặt nằm ở `models/client-surface.ts`. `SessionService.login` kiểm bề mặt sau khi mật khẩu đúng, cùng chỗ kiểm `DISABLED`, và trả đúng `401` của sai mật khẩu (không có `code`, ADR 0025); `GoogleLoginService` từ chối `backoffice` bằng `401` lỗi chung trước khi xác minh `idToken`. Route khác bỏ qua header; CORS ở `main.ts` không giới hạn header nên header này đi qua preflight. Client phải gắn header: CMS Ticket 15, Storefront Ticket 50.

Link đặt mật khẩu dùng chung chạy theo Ticket 96: bảng `auth_email_tokens` (loại `ACTIVATION` 24 giờ, `PASSWORD_RESET` 1 giờ; chỉ lưu hash; partial unique index giữ tối đa một token cùng loại còn dùng được mỗi Tài khoản). `AuthService.issueSetPasswordLink` (chuyển tiếp tới `EmailLinkService`, `services/email-link/email-link.service.ts`) khoá dòng `users`, kiểm lại loại link với trạng thái vừa đọc (sai thì không phát; quên mật khẩu và gửi lại Link kích hoạt dùng `tryIssueSetPasswordLink`, kiểm thêm email caller đã đọc và trả `null` nếu khác, từ Ticket 97), thu hồi token cùng loại, tạo token mới và trả link `{FRONTEND_URL|CMS_URL}/set-password?token=…` theo loại Tài khoản; caller gửi email sau khi hàm trả về. `POST /auth/set-password` `{ token, password }` (`services/email-link/set-password.service.ts`) băm mật khẩu trước giao dịch, rồi trong một giao dịch khoá Tài khoản, đọc lại token, kiểm hiệu lực và loại/trạng thái, đánh dấu đã dùng, đặt mật khẩu, ghi `email_verified_at` nếu còn trống và cấp phiên như login. `ACTIVATION` chỉ cho `CUSTOMER PENDING` (→ `ACTIVE`); `INVITATION` (24 giờ, Ticket 97) chỉ cho `STAFF PENDING` (→ `ACTIVE`, không hỏi consent); `PASSWORD_RESET` chỉ cho `ACTIVE`, tăng `session_version` và thu hồi mọi refresh token. Link sai/đã dùng/hết hạn/bị thay/sai loại → `400 code: invalid_link` (ADR 0025). `users.password_hash`, `users.phone` nullable và có `UserStatus.PENDING`; chỉ `ACTIVE` đăng nhập, refresh (giao dịch khoá dòng `users`, đọc lại trạng thái và `session_version` trước khi cấp) và dùng access token (`JwtStrategy`). `users.full_name` nullable từ 97 (Staff được mời chưa có họ tên); kết quả đăng nhập và `GET /me` trả `fullName` null được.

Đổi mật khẩu và đăng xuất mọi thiết bị chạy theo Ticket 100:

- `PUT /me/password` (`api/controllers/account-password.controller.ts`, `services/password/change-password.service.ts`), mọi loại Tài khoản, throttle như login. Kiểm mật khẩu hiện tại và băm mật khẩu mới ngoài giao dịch; trong giao dịch khoá dòng `users`, kiểm lại `ACTIVE`, `session_version` của access token và hash vừa kiểm (khác → `401`), đổi mật khẩu, tăng `session_version`, thu hồi mọi refresh token, cấp cặp mới. Cookie refresh chỉ gửi sau commit; route không đọc cookie (Path `/api/v1/auth`).
- `POST /auth/logout-all`: trong một giao dịch khoá dòng `users`, tăng `session_version`, thu hồi mọi refresh token; xoá cookie, không cấp phiên mới.
- Reuse (BR-AUTH-05) chỉ tính cho token đã xoay vòng: `refresh_tokens.rotated_at` đặt cùng `revoked_at` khi xoay vòng (migration `20261210120000_refresh_token_rotated_at`). Token bị thu hồi vì logout, logout-all, đổi mật khẩu, đặt lại mật khẩu hay vô hiệu hoá chỉ trả `401`, không thu hồi các phiên khác; nhờ vậy thiết bị cũ tự refresh sau khi đổi mật khẩu không làm mất phiên mới của trình duyệt vừa đổi. Migration đánh dấu mọi token đã thu hồi trước đó là đã xoay vòng (không phân biệt được hai loại), nên gửi lại chúng vẫn bị coi là reuse như trước.
- `GET /auth/me` đã gỡ; `GET`/`PATCH /me` ở `user-profile` đọc cách đăng nhập qua `AuthService.signInMethodsOf`.
- Log lỗi gửi thư (`utils/send-best-effort.util.ts`) không chứa email: message ghi id Tài khoản hoặc tên luồng, lỗi mailer chỉ được log dưới dạng tên, `code`/`responseCode`, message và stack đã che mọi chuỗi có `@`; không log object lỗi (nodemailer gắn địa chỉ vào `rejected`, `response`, message).

Đăng ký, kích hoạt và quên mật khẩu chạy theo Ticket 103 (§5.1), dùng link của 96:

- `POST /auth/register` `{ email, fullName, consent, locale }` (`services/signup/registration.service.ts`). Kiểm `consent=true` trước khi tra email; sai → `400 code: consent_required`. Mọi request hợp lệ trả cùng `202` "Check your email to activate your account.". Email mới: một giao dịch tạo Khách hàng `PENDING` (`password_hash`/`phone` null, `emailLocale`/`interfaceLocale` theo `locale`), ghi đồng ý `SIGNUP` với `PRIVACY_POLICY_VERSION` đang hiệu lực, có `marketingConsent` thì ghi thêm một dòng `marketing_email` `SIGNUP` (cả `false`; vắng thì không ghi, Ticket 112), phát Link kích hoạt. Khách hàng `PENDING` đã có: chỉ thay link, không sửa hồ sơ, ngôn ngữ hay bằng chứng, kể cả lựa chọn marketing. Tài khoản khác (`ACTIVE`, `DISABLED`, nội bộ): không đổi gì, gửi thư "có người vừa thử đăng ký" kèm link quên mật khẩu. Hai đăng ký đồng thời: request thua chạm unique `email`, giao dịch của nó rollback, rồi chạy nhánh Tài khoản đã có nên vẫn `202`.
- `POST /auth/resend-activation` `{ email }`: chỉ Khách hàng `PENDING` nhận link mới; không ghi bằng chứng; luôn cùng phản hồi.
- `POST /auth/set-password` nhận thêm `consent?`. Sau khi link hợp lệ (link sai luôn `invalid_link` trước), Link kích hoạt của Tài khoản thiếu bằng chứng còn hiệu lực cần `consent=true`; thiếu → `400 code: consent_required`, link chưa dùng, không đổi gì. Đủ thì ghi đồng ý `ACCOUNT` trong cùng giao dịch dùng link và cấp phiên. Tài khoản đã có bằng chứng (kể cả bản chính sách cũ) không bị hỏi lại.
- `POST /auth/forgot-password`: `ACTIVE` (cả Khách hàng Google chưa có mật khẩu) nhận link đặt lại; Khách hàng `PENDING` nhận Link kích hoạt; `DISABLED`, nội bộ `PENDING`, email không tồn tại không nhận thư. Luôn cùng phản hồi.
- Thư (`infrastructure/mail/identity-mail-templates.ts`): Khách hàng theo `emailLocale` (vi/en), Tài khoản nội bộ tiếng Việt. Gửi sau commit, lỗi gửi chỉ log, không rollback; người dùng lấy link mới bằng gửi lại hoặc quên mật khẩu.
- `POST /auth/google` nhận thêm `marketingConsent?` (Ticket 112): tạo mới ghi dòng `marketing_email` `SIGNUP` cùng giao dịch; Tài khoản đã có (kể cả `ACTIVE`) mà chưa có lựa chọn ghi `ACCOUNT` trước khi cấp phiên; đã có lựa chọn thì giữ nguyên. Response không đổi; client đọc `GET /me/consents/marketing-email` (`null`) để biết cần hỏi ([administration.md §2.4.1](administration.md#241-đồng-ý-email-marketing)).
- Bằng chứng đồng ý qua Port `ConsentEvidence` (`services/contracts/consent-evidence.port.ts`), ghép với `AdministrationService` ở `src/composition/consent-evidence.module.ts` ([ADR 0026](../../adr/0026-auth-legacy-consent-and-coordinated-release.md), [administration.md §2.3](administration.md#23-interface-public)).
- Rate limit: `register`, `resend-activation`, `forgot-password` có `EmailThrottlerGuard` (1 request/phút cho mỗi cặp route + email, đếm trên Redis chung mọi instance; thiếu email thì không đếm) cộng mức chung theo IP. Redis lỗi: mọi route Auth trả `503` ([03-api.md §1](../03-api.md#1-request-pipeline), Ticket 107).
- Đã gỡ `verify-email`, `resend-verification`, `reset-password`, mã 6 chữ số, `MAX_VERIFY_ATTEMPTS` và hai bảng token cũ (migration `20261209140000_drop_legacy_auth_tokens`). Token cũ không được chuyển.

Đến khi các Ticket theo [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) xong, code vẫn chạy theo cách cũ. Đừng coi §§1–9, [business/07](../../business/07-identity-access.md) hay [05-auth-security.md](../05-auth-security.md) §3 là hành vi hiện tại ở những điểm sau:

- Chưa chuyển dữ liệu cũ sang `PENDING` theo 104. Đăng nhập bằng mật khẩu vẫn cần `email_verified_at`, nên Khách hàng cũ chưa xác thực email chỉ vào được qua quên mật khẩu.
- CMS còn module `src/modules/roles/` và `InternalAccountRoles.vue` gọi 9 route Vai trò đã gỡ, và có thể còn đọc Quyền từ JWT thay vì `GET /me` (CMS Ticket 12).
- Đăng nhập Google (`POST /auth/google`, `data/google/google-oauth-identity.verifier.ts`, kiểm `audience` = `GOOGLE_CLIENT_ID`, thiếu biến → 401) liên kết qua cột `users.google_subject`, chưa có `user_auth_providers`. Hành vi đồng ý và kích hoạt theo §5.2 (Ticket 98); Storefront chưa gửi `consent` và chưa xử lý `consent_required` của route này.
- Outbox và sự kiện (§6), job dọn token (§7) chưa có. `guest_order_sessions` không thuộc thiết kế mục tiêu theo ADR 0027. Bảng `users` chia sở hữu theo cột với `user-profile`. Luật R17 (`npm run conventions:check`) chặn module khác truy cập bảng này; ranh giới cột giữa `auth` và `user-profile` chỉ kiểm bằng review ([Ticket 57](../../../supporting/plan/tasks/done/57-lint-module-boundary-rules.md)).
