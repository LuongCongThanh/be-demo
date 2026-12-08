# Module `auth`

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../02-modules.md`](../02-modules.md). Nguồn nghiệp vụ: [business/02](../../business/02-actors-permissions.md), [business/07](../../business/07-identity-access.md), [business/03](../../business/03-user-stories.md) E5. Bảo mật: [../05-auth-security.md](../05-auth-security.md). Tách từ module `identity` cũ cùng với [`user-profile`](./user-profile.md): [ADR 0023](../../adr/0023-split-identity-into-auth-and-user-profile.md).

> **Phân biệt thiết kế mục tiêu và hiện trạng:** §§1–9 ghi thiết kế mục tiêu; chúng không khẳng định các luồng đã được triển khai. Kiểm kê mã hiện tại và khác biệt nằm ở §10.

> **Đã có thiết kế mới hơn:** [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) và [../05-auth-security.md](../05-auth-security.md) §§2–3 (hai Vai trò cố định, Link kích hoạt, Lời mời, không khoá đăng nhập, một endpoint đổi mật khẩu). Chỗ nào §§1–9 mâu thuẫn với chúng thì ADR 0022 thắng.

## 1. Trách nhiệm (thiết kế mục tiêu)

- Xác thực và phân quyền cho **cả storefront lẫn back-office** bằng một bộ API `/auth/*` dùng chung; hai bề mặt chỉ khác header `X-Client-Surface` và token.
- Sở hữu: các cột đăng nhập của `users` (email, mật khẩu, `google_subject`, Trạng thái Tài khoản, `session_version`, loại Tài khoản), Phiên đăng nhập (refresh token), token gửi qua email (Link kích hoạt, Lời mời, đặt lại mật khẩu), Vai trò và Quyền.
- Không sở hữu: Hồ sơ (họ tên, số điện thoại, ngôn ngữ), sổ địa chỉ và việc Admin quản lý Tài khoản. Các phần đó thuộc [`user-profile`](./user-profile.md), module này gọi sang `auth` qua `AuthService` mỗi khi cần tạo Tài khoản, đổi Trạng thái hay thu hồi phiên ([ADR 0023](../../adr/0023-split-identity-into-auth-and-user-profile.md)).
- Quy tắc: mỗi email thuộc **một** Tài khoản (không phân biệt hoa thường); Tài khoản nội bộ có đúng một Vai trò `staff` hoặc `admin` và không dùng được storefront ([ADR 0005](../../adr/0005-four-actor-authorization-model.md)).
- Không sở hữu: đơn của Khách vãng lai, audit log (`admin-config`).

## 2. Mô hình (thiết kế mục tiêu)

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.1](../11-database.md#41-identity).

- `users` — chỉ các cột đăng nhập nêu ở §1; cột hồ sơ thuộc `user-profile`
- `refresh_tokens` — Phiên đăng nhập, xoay vòng
- `auth_email_tokens` — token một lần gửi qua email, loại activation/password_reset/invitation (96/97); 103 gỡ `password_reset_tokens` và `email_verification_tokens` cũ
- `roles`, `role_permissions`, `user_roles` — bị bỏ khi hiện thực [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) (Ticket 94)
- `guest_order_sessions` — phiên 30 phút của Khách vãng lai với một đơn

`audit_logs` thuộc `admin-config`; `auth` ghi vào qua port `AuditLog`.

## 3. Interface cho module khác (thiết kế mục tiêu)

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                           | Dùng bởi                                |
| ----------------------------------------------------------------------------- | --------------------------------------- |
| `AuthModule` export `PassportModule` (strategy `jwt`)                         | Guard `@Authorize` của mọi module       |
| `AuthService.createStaffAccount`, `AuthService.changeStatus`                  | `user-profile` (§10.1)                  |
| `findVerifiedUserByEmail(email)`                                              | `ordering` (gắn đơn lúc đặt, BR-ORD-08) |
| `issueGuestOrderSession(orderId)` / `verifyGuestOrderSession(token, orderId)` | `ordering`                              |

Các hàm ngoài `AuthService` là hợp đồng mục tiêu, chưa có trong code.

Bằng chứng đồng ý thuộc `compliance`, không thuộc Auth. Auth dùng Port đọc/ghi bằng chứng; adapter do compliance sở hữu được ghép tại composition root, nhập vào transaction đang mở. Đây là ngoại lệ phụ thuộc có giới hạn ở [ADR 0026](../../adr/0026-auth-legacy-consent-and-coordinated-release.md), không import ngược Nest module. 103 triển khai trước khi 36 tích hợp checkout.

## 4. API (thiết kế mục tiêu)

Theo [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) và use-case ở [business/07](../../business/07-identity-access.md). Mọi path có tiền tố `/api/v1`. Module này có **10 API**: 7 dùng chung, 3 chỉ storefront. 13 API còn lại của bộ Tài khoản (`GET`/`PATCH /me`, `/admin/staff/*`, `/admin/customers/*`) ở [user-profile.md §4](./user-profile.md#4-api-thiết-kế-mục-tiêu).

- `/auth/*`: mở và đóng Phiên đăng nhập, và các luồng bằng token gửi qua email. Không cần đăng nhập, trừ `logout`, `logout-all`.
- `PUT /me/password`: path thuộc nhóm `/me` nhưng là việc của `auth` vì đổi mật khẩu và thu hồi phiên.
- Controller của các route dùng chung nằm ở `presentation/controllers/`, không ở `storefront/` ([ADR 0015](../../adr/0015-one-layered-architecture-for-every-module.md)).

### 4.1. Header `X-Client-Surface`

Storefront và CMS gắn header này vào **mọi** request trong API client dùng chung của mình: `storefront` hoặc `backoffice`. Chỉ `POST /auth/login` và `POST /auth/google` đọc nó (BR-AUTH-08); các API khác bỏ qua.

- Thiếu header hoặc giá trị lạ: `400` (lỗi của client, không phải lỗi đăng nhập).
- Loại Tài khoản không khớp header: cùng lỗi `401` với sai mật khẩu.
- Gửi sai header không vượt quyền được, vì nó chỉ thu hẹp loại Tài khoản được nhận.
- Không đoán bề mặt từ `Origin`: hỏng khi gọi từ server Next.js, Swagger, test, và khi hai app chung domain.

### 4.2. Dùng chung mọi loại Tài khoản (7)

| Method | Path                    | Auth                         | Use-case                | Ghi chú                                                                                                                                                                                                                                                                                                                                                                          |
| ------ | ----------------------- | ---------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/auth/login`           | —, header `X-Client-Surface` | US-502, US-1202         | Body `{ email, password }`. Không khoá Tài khoản; chỉ rate limit (BR-AUTH-07)                                                                                                                                                                                                                                                                                                    |
| `POST` | `/auth/forgot-password` | —                            | US-503, US-1203         | Luôn cùng một phản hồi. Server chọn link storefront (`FRONTEND_URL`) hay CMS (`CMS_URL`) theo loại Tài khoản                                                                                                                                                                                                                                                                     |
| `POST` | `/auth/set-password`    | —                            | US-501, US-1201, US-503 | Body `{ token, password, consent?, policyVersion? }`. Kích hoạt Khách hàng thiếu bằng chứng cần đồng ý đúng phiên bản sau khi kiểm link (103); chưa đồng ý không dùng token. Một endpoint cho Link kích hoạt, Lời mời và link đặt lại; server tra loại token để chạy đúng hiệu ứng. Token chỉ được kiểm ở đây, không có API kiểm token riêng. Thành công thì cấp phiên như login |
| `POST` | `/auth/refresh`         | cookie refresh               | —                       | Xoay vòng refresh token (BR-AUTH-05)                                                                                                                                                                                                                                                                                                                                             |
| `POST` | `/auth/logout`          | Đăng nhập                    | US-508, US-1205         | Thu hồi phiên của thiết bị này                                                                                                                                                                                                                                                                                                                                                   |
| `POST` | `/auth/logout-all`      | Đăng nhập                    | US-508, US-1205         | Thu hồi mọi phiên (BR-AUTH-06)                                                                                                                                                                                                                                                                                                                                                   |
| `PUT`  | `/me/password`          | Đăng nhập                    | US-507, US-1204         | Body `{ currentPassword, newPassword }`. Thu hồi mọi phiên khác, trả cặp token mới cho phiên đang dùng (BR-AUTH-06)                                                                                                                                                                                                                                                              |

### 4.3. Chỉ storefront (3)

| Method | Path                      | Auth                         | Use-case | Ghi chú                                                                                                                                                                                                                                                |
| ------ | ------------------------- | ---------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST` | `/auth/register`          | —                            | US-501   | Body `{ email, fullName, consent, policyVersion, locale }`; `locale` (`vi`/`en`) là ngôn ngữ storefront, thành ngôn ngữ email (BR-AUTH-10). Luôn cùng một phản hồi (BR-AUTH-01)                                                                        |
| `POST` | `/auth/resend-activation` | —                            | US-501   | Body `{ email }`. Luôn cùng một phản hồi                                                                                                                                                                                                               |
| `POST` | `/auth/google`            | —, header `X-Client-Surface` | US-502   | Body `{ idToken, consent?, policyVersion?, locale? }`; đồng ý đúng phiên bản bắt buộc khi tạo mới hoặc kích hoạt `PENDING` thiếu bằng chứng, sau khi xác minh Google; `locale` dùng khi tạo Tài khoản (BR-AUTH-10). Header `backoffice` thì bị từ chối |

### 4.4. Chỉ back-office

Không có route back-office nào trong thiết kế mục tiêu. Admin quản lý Quản lý shop và Khách hàng ở [user-profile.md §4.4, §4.6](./user-profile.md#4-api-thiết-kế-mục-tiêu).

### 4.5. Gỡ bỏ so với code hiện tại (Breaking Change)

| Route hiện tại                                                                                       | Thay bằng                      |
| ---------------------------------------------------------------------------------------------------- | ------------------------------ |
| `POST /auth/verify-email`                                                                            | `POST /auth/set-password`      |
| `POST /auth/resend-verification`                                                                     | `POST /auth/resend-activation` |
| `POST /auth/reset-password`                                                                          | `POST /auth/set-password`      |
| `GET /auth/me`                                                                                       | `GET /me` (`user-profile`)     |
| 9 route Vai trò: `/admin/permissions`, `/admin/roles*`, `/admin/internal-accounts/:accountId/roles*` | Không thay (ADR 0022)          |

Theo [workspace.md](../../../agents/workspace.md), Breaking Change tăng số minor của Contract Version; CMS và Storefront sửa trên PR bump `chore/contract-openapi-v*`. Bản triển khai cuối không giữ route cũ song song, không tạo `/v2`. [ADR 0026](../../adr/0026-auth-legacy-consent-and-coordinated-release.md) cho PR trung gian chưa triển khai giữ handler/bảng cũ tới khi 103 chuyển producer/consumer và gỡ hết; chỉ triển khai khi Backend, CMS, Storefront cùng sẵn sàng.

## 5. Luồng mục tiêu (chưa đồng nghĩa đã triển khai)

### 5.1. Đăng ký và xác thực email (mục tiêu)

Ticket 103: đăng ký tạo Khách hàng `PENDING` không mật khẩu, lưu đồng ý đúng phiên bản, tạo Link kích hoạt. Đăng ký lại cho Tài khoản đã có không bổ sung bằng chứng thay chủ Tài khoản. Dùng link: kiểm token/trạng thái rồi thu đồng ý còn thiếu; trong cùng giao dịch ghi bằng chứng, đặt mật khẩu, xác thực email, kích hoạt, dùng token và cấp phiên. Thiếu đồng ý/phiên bản không khớp: `400 consent_required`, giữ link chưa dùng. Điểm "Tài khoản vừa kích hoạt" dành cho 30 gắn đơn; outbox `identity.email-verified` là cơ chế tích hợp mục tiêu, chưa khẳng định đã có code. Chuyển dữ liệu cũ ở 104 giữ mật khẩu Google không rõ nguồn gốc, không suy đoán bằng timestamp (ADR 0026).

### 5.2. Đăng nhập Google (mục tiêu)

Sau khi xác minh Google: chưa có Tài khoản hoặc `PENDING` thiếu bằng chứng thì thu đồng ý đúng phiên bản; chưa đủ trả `400 consent_required`, không liên kết/kích hoạt/cấp phiên. Đủ thì một giao dịch ghi bằng chứng, tạo mới hoặc kích hoạt, xác thực email, thu hồi Link kích hoạt và cấp phiên. Google mới có `password_hash=null`; không xoá mật khẩu khi liên kết Tài khoản đã có. Subject khác bị từ chối cả ở `ACTIVE` và `PENDING`; nội bộ/`DISABLED` nhận lỗi chung. 98 dùng điểm kích hoạt của 103 để 30 tích hợp gắn đơn.

### 5.3. Đổi Trạng thái Tài khoản (mục tiêu)

`AuthService.changeStatus` chạy trong giao dịch của caller (`user-profile`, đã khoá dòng `users`). Vô hiệu hoá: `status=disabled`, `session_version += 1`, thu hồi mọi refresh token. Guard so `session_version` trong access token với giá trị hiện tại ở mỗi request ([05-auth-security](../05-auth-security.md) §5) → phiên cũ mất hiệu lực ngay. Đổi/đặt lại mật khẩu cũng tăng `session_version`. Audit của thao tác back-office do `user-profile` ghi.

### 5.4. Vai trò và Quyền (mục tiêu)

Theo [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md): hai Vai trò cố định, bảng Vai trò → Quyền nằm trong code, guard và `/me` tính Quyền từ `AccountType` qua hằng số; JWT không mang claim `permissions`, client đọc Quyền từ `/me` (94/100). Không có route tạo, sửa, xoá hay gán Vai trò.

### 5.5. Tạo Admin (mục tiêu)

Không có endpoint HTTP hay CLI. Admin được tạo một lần bằng seed: `npm run db:seed` đọc `ADMIN_BOOTSTRAP_EMAIL` và `ADMIN_BOOTSTRAP_PASSWORD`, băm mật khẩu bằng argon2, tạo Tài khoản `ADMIN` đã xác thực email; sau 94 Vai trò/Quyền suy ra từ `AccountType`, không seed các bảng Vai trò. Chạy lại an toàn: email đã có thì chỉ đảm bảo loại `ADMIN`, không ghi đè mật khẩu; đã có Admin khác email thì bỏ qua (hệ thống luôn có đúng một Admin).

## 6. Sự kiện mục tiêu

| Phát                                                                                                    | Nghe |
| ------------------------------------------------------------------------------------------------------- | ---- |
| `identity.email-verification-requested`, `identity.password-reset-requested`, `identity.email-verified` | —    |

## 7. Job mục tiêu

| Job               | Tần suất | Hành vi                                                                                                                                   |
| ----------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Dọn token hết hạn | Mỗi ngày | Dọn refresh token và `guest_order_sessions` quá hạn; không xoá lịch sử `auth_email_tokens` theo job cũ vì cần trạng thái Lời mời (103/97) |

## 8. Bao phủ mục tiêu

US-501–503, US-507, US-508, US-1201–1205; business/02 §1–2, §4; ADR 0005, ADR 0011, ADR 0022.

## 9. Câu hỏi mở của thiết kế mục tiêu

- Refresh có hạn 7 ngày không dùng theo BR-AUTH-05; access TTL là cấu hình kỹ thuật. Không coi đề xuất refresh 30 ngày cũ là yêu cầu còn mở.
- Quy trình thu lại đồng ý khi đổi chính sách nằm ngoài 103; đợt này chỉ bù bằng chứng thiếu (ADR 0026).

## 10. Hiện trạng triển khai (as-built)

### 10.1. Ranh giới và hành vi hiện tại

- `src/modules/auth/` hiện thực đăng ký, đăng nhập (mật khẩu, Google), Phiên đăng nhập, xác thực email, quên/đặt lại mật khẩu, `GET /auth/me`, Vai trò/Quyền và 9 route quản lý Vai trò. `AuthModule` export `PassportModule` (strategy `jwt` cho guard của mọi module) và `AuthService`.
- `AuthService` (`application/auth.service.ts`) là class công khai duy nhất, chỉ `user-profile` dùng: `createStaffAccount` (kiểm email trùng, băm argon2 ngoài giao dịch, tạo Tài khoản `STAFF` gán Vai trò `Staff`, audit `staff.create` trong một giao dịch) và `changeStatus` (vô hiệu hoá: chặn Tài khoản giữ Vai trò `Admin`, tăng `session_version`, thu hồi mọi refresh token; chạy trong giao dịch của caller).
- Route hiện có: `POST /auth/register`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/logout`, `/auth/logout-all`, `GET /auth/me`; `/admin/permissions`, CRUD `/admin/roles`, `PUT`/`DELETE /admin/internal-accounts/:accountId/roles/:roleId`. Chưa có `PUT /me/password`.
- Đăng ký tạo Tài khoản Customer chưa xác minh và mã email 6 chữ số; xác thực email giới hạn 5 lần thử sai cho mỗi mã, hết hạn sau 10 phút. Gửi email là best-effort sau khi ghi dữ liệu. Đăng nhập cần mật khẩu hợp lệ, Tài khoản đang hoạt động và email đã xác minh; access JWT mang claim Vai trò/Quyền và `sessionVersion`. Refresh token được xoay vòng, lưu hash; phát hiện dùng lại sẽ thu hồi các refresh token còn hoạt động. Đặt lại mật khẩu thu hồi refresh token.
- Đăng nhập Google: `POST /auth/google` nhận Google ID token, kiểm bằng `OAuth2Client.verifyIdToken` với `audience` = `GOOGLE_CLIENT_ID` (`infrastructure/google-oauth-identity.verifier.ts`); thiếu biến → 401. Liên kết lưu ở cột `users.google_subject`. Email chưa có Tài khoản → tạo Customer đã xác thực email; email thuộc Tài khoản không phải `CUSTOMER` hoặc không `ACTIVE` → 401 lỗi chung; Customer chưa xác thực email → 401 `Email is not verified` (khác §5.2).
- Gán/gỡ Vai trò, đổi Quyền hoặc tên Vai trò đang được gán: một giao dịch gồm thay đổi, `session_version += 1`, thu hồi refresh token của mọi Tài khoản bị ảnh hưởng và audit. Vai trò `Admin` read-only, chỉ một Tài khoản giữ; Vai trò hệ thống không xoá, không đổi tên. Phần này bị gỡ ở Ticket 94.
- Không có CLI. Admin tạo bằng seed (§5.5).
- Outbox và sự kiện ở §§5–6, phiên Khách vãng lai và job dọn token là thiết kế mục tiêu, chưa có trong code.
- Thời hạn access token mặc định `15m`, refresh token `7d` (cấu hình được); mã xác thực email `10 phút`, đặt lại mật khẩu `1 giờ`.

### 10.2. Kiểm kê file triển khai

Đường dẫn tính từ `src/modules/auth/`. File `*.spec.ts` liệt kê ở §10.3.

| File / thư mục                                                                                                              | Trách nhiệm                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.module.ts`                                                                                                            | `AuthModule`: JWT, Passport, controller, binding port → adapter; export `PassportModule`, `AuthService`.                                       |
| `api/controllers/auth.controller.ts`                                                                                        | `AuthController`: đăng ký, xác minh email, login, Google, refresh, `GET /auth/me`, logout.                                                     |
| `api/controllers/password.controller.ts`                                                                                    | `PasswordController`: `/auth/forgot-password`, `/auth/reset-password` (giữ `operationId` cũ của `AuthController`).                             |
| `api/controllers/refresh-token-cookie.ts`                                                                                   | `RefreshTokenCookie`: đọc/đặt/xoá cookie HttpOnly chứa refresh token.                                                                          |
| `api/dto/*.dto.ts`                                                                                                          | DTO của `/auth/*`: register, login, Google, verify/resend, forgot/reset, response login/refresh/me/message.                                    |
| `api/guards/email-throttler.guard.ts`                                                                                       | `EmailThrottlerGuard`: giới hạn in-memory theo route và email/IP cho resend và forgot-password.                                                |
| `api/guards/jwt.strategy.ts`                                                                                                | `JwtStrategy`: xác thực Bearer JWT, từ chối user không còn tồn tại, sai `sessionVersion` hoặc sai loại Tài khoản.                              |
| `admin/controllers/admin-role.controller.ts`, `admin/dto/*`, `admin/mappers/role-response.mapper.ts`                        | 9 route quản lý Vai trò, gán/gỡ Vai trò (bị gỡ ở Ticket 94).                                                                                   |
| `services/auth.service.ts`                                                                                                  | `AuthService`: class công khai cho `user-profile` (§10.1).                                                                                     |
| `services/token.service.ts`, `services/send-best-effort.util.ts`                                                            | Dùng chung cho nhiều nhóm: sinh và hash token; gửi email best-effort.                                                                          |
| `services/login/session.service.ts`, `session-issuer.service.ts`                                                            | Login, refresh rotation, reuse detection, logout; `SessionIssuerService` ký JWT và tạo refresh token.                                          |
| `services/login/google-login.service.ts`                                                                                    | Đăng nhập/tạo Customer bằng Google ID token.                                                                                                   |
| `services/login/current-account.service.ts`                                                                                 | `CurrentAccountService`: allow-list cho `GET /auth/me`.                                                                                        |
| `services/signup/registration.service.ts`, `email-verification.service.ts`                                                  | Đăng ký Customer, mã xác minh email, resend.                                                                                                   |
| `services/password/password.service.ts`, `password-reset.service.ts`                                                        | argon2; quên/đặt lại mật khẩu.                                                                                                                 |
| `services/roles/role.service.ts`, `role-assignment.service.ts`, `role-claims.service.ts`                                    | `RoleService` (CRUD Vai trò, `assertNotAdminHolder`), `RoleAssignmentService` (gán/gỡ Vai trò), `RoleClaimsService` (Vai trò/Quyền cho token). |
| `services/contracts/account.repository.ts`, `auth-token.repository.ts`, `role.repository.ts`, `google-identity.verifier.ts` | Port: cột đăng nhập của `users`; `refresh_tokens` và token email; `roles`/`role_permissions`/`user_roles`; Google ID token.                    |
| `data/prisma/prisma-account.repository.ts`, `prisma-auth-token.repository.ts`, `prisma-role.repository.ts`                  | Adapter Prisma của các port trên; đổi P2002 trên `email` thành `ConflictError`.                                                                |
| `data/google/google-oauth-identity.verifier.ts`                                                                             | Adapter `OAuth2Client` của `GoogleIdentityVerifier`.                                                                                           |
| `models/account.model.ts`, `auth-token.model.ts`, `auth-rules.ts`, `role.model.ts`, `role-rules.ts`                         | Model và luật thuần: Tài khoản đăng nhập, token, Vai trò/Quyền, thông điệp lỗi.                                                                |

### 10.3. Kiểm kê test

| File                                                                                           | Mục đích                                                                                                      |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/modules/auth/services/**/*.spec.ts`                                                       | `AuthService` (tạo Staff, đổi Trạng thái), `CurrentAccountService`, password, token, đăng ký, session, reset. |
| `src/modules/auth/api/guards/jwt.strategy.spec.ts`, `api/guards/email-throttler.guard.spec.ts` | `sessionVersion` của JWT; throttle theo email/route.                                                          |
| `test/shared/auth/*.e2e-spec.ts`                                                               | Mọi route `/auth/*`: đăng ký, xác minh, login, Google, refresh, logout, quên/đặt lại mật khẩu, rate limit.    |
| `test/admin/auth/roles.e2e-spec.ts`, `test/admin/auth/admin-roles.e2e-spec.ts`                 | Phân tách actor, guard Vai trò, quản lý và gán Vai trò.                                                       |

### 10.4. Khoảng trống phạm vi

- Outbox/sự kiện, phiên Khách vãng lai và job dọn token chỉ có trong thiết kế mục tiêu.
- Bảng `users` chia sở hữu theo cột với `user-profile`; chưa có luật lint chặn module khác ghi cột đăng nhập ([Ticket 57](../../../supporting/plan/tasks/todo/57-users-table-ownership/spec.md)).
