# Module `identity`

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../02-modules.md`](../02-modules.md). Nguồn nghiệp vụ: [business/02](../../business/02-actors-permissions.md), [business/03](../../business/03-user-stories.md) E5, US-1001. Bảo mật: [../05-auth-security.md](../05-auth-security.md).

> **Phân biệt thiết kế mục tiêu và hiện trạng:** §§1–9 dưới đây ghi thiết kế mục tiêu/kế hoạch; chúng không khẳng định các luồng đã được triển khai. Kiểm kê mã hiện tại, các khác biệt và giới hạn phạm vi nằm ở §10.

> **Đã có thiết kế mới hơn:** [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) và [../05-auth-security.md](../05-auth-security.md) §§2–3 (hai Vai trò cố định, Link kích hoạt, Lời mời, không khoá đăng nhập, một endpoint đổi mật khẩu). Chỗ nào §§1–9 dưới đây mâu thuẫn với chúng thì ADR 0022 thắng; viết lại §§1–9 khi hiện thực Ticket của ADR 0022.

## 1. Trách nhiệm (thiết kế mục tiêu)

- Sở hữu: Tài khoản (Khách hàng, Staff, Admin), vai trò và phân quyền, xác thực/đăng nhập, phiên (refresh token, `session_version`), token xác thực email và đặt lại mật khẩu.
- Không sở hữu: hồ sơ Khách hàng và sổ địa chỉ. Module `customer` trong tương lai sở hữu hồ sơ Khách hàng và quản lý địa chỉ; module này chưa có, hồ sơ và sổ địa chỉ hiện nằm tạm trong `identity` (§10.1).
- Quy tắc: mỗi email thuộc **một** Tài khoản (không phân biệt hoa thường); Tài khoản nội bộ có đúng một vai trò `staff` hoặc `admin` và không dùng được storefront: một endpoint `/auth/login` chung trả `role`, FE từ chối sai kênh, server chặn route chỉ dành cho Khách hàng bằng `@AuthorizeAccountType('CUSTOMER')` ([ADR 0005](../../adr/0005-four-actor-authorization-model.md)).
- Không sở hữu: đơn của Khách vãng lai (`ordering` gắn `user_id` theo luồng email xác thực mục tiêu), audit log (`admin-config`).

## 2. Mô hình (thiết kế mục tiêu)

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.1](../11-database.md#41-identity).

- `users` — Tài khoản Khách hàng/Staff/Admin
- `user_auth_providers` — liên kết đăng nhập Google
- `refresh_tokens` — phiên đăng nhập, xoay vòng
- `password_reset_tokens`, `email_verification_tokens` — token một lần cho đặt lại mật khẩu, xác minh email
- `guest_order_sessions` — phiên 30 phút của Khách vãng lai với một đơn

Hồ sơ Khách hàng và địa chỉ thuộc module `customer` trong tương lai; `identity` không sở hữu `customer_addresses`.
`audit_logs` thuộc `admin-config`; `identity` ghi vào qua service.

## 3. Interface cho module khác (thiết kế mục tiêu)

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                           | Dùng bởi                                |
| ----------------------------------------------------------------------------- | --------------------------------------- |
| `getActor(request)` → `{ kind: guest                                          | customer                                | staff | admin, userId?, guestOrderId? }` | Guard của mọi module |
| `findVerifiedUserByEmail(email)`                                              | `ordering` (gắn đơn lúc đặt, BR-ORD-08) |
| `issueGuestOrderSession(orderId)` / `verifyGuestOrderSession(token, orderId)` | `ordering`                              |
| `getLocale(userId)`                                                           | `notifications`                         |

Các interface trong bảng là hợp đồng mục tiêu, không phải toàn bộ API hiện có; xem §10 để biết hiện trạng.

## 4. API (thiết kế mục tiêu)

Theo [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md) và use-case ở [business/07](../../business/07-identity-access.md), [business/08](../../business/08-customer-account.md). Mọi path có tiền tố `/api/v1`. Có **23 API**: 9 dùng chung, 3 chỉ storefront, 7 chỉ Admin, 4 cho Quản lý shop và Admin quản lý Khách hàng (§4.6). Quy tắc chia nhóm:

- `/auth/*`: mở và đóng Phiên đăng nhập, và các luồng bằng token gửi qua email. Không cần đăng nhập, trừ `logout`, `logout-all`.
- `/me/*`: dữ liệu của chính Tài khoản đang đăng nhập, cho **mọi** loại Tài khoản.
- `/admin/staff/*`: Admin quản lý Tài khoản Quản lý shop. URL dùng tên trong code `staff`; nhãn "Quản lý shop" chỉ ở giao diện.
- `/admin/customers/*`: Quản lý shop và Admin xem và khoá Tài khoản Khách hàng.

### 4.1. Header `X-Client-Surface`

Storefront và CMS gắn header này vào **mọi** request trong API client dùng chung của mình: `storefront` hoặc `backoffice`. Chỉ `POST /auth/login` và `POST /auth/google` đọc nó (BR-AUTH-08); các API khác bỏ qua.

- Thiếu header hoặc giá trị lạ: `400` (lỗi của client, không phải lỗi đăng nhập).
- Loại Tài khoản không khớp header: cùng lỗi `401` với sai mật khẩu.
- Gửi sai header không vượt quyền được, vì nó chỉ thu hẹp loại Tài khoản được nhận.
- Không đoán bề mặt từ `Origin`: hỏng khi gọi từ server Next.js, Swagger, test, và khi hai app chung domain.

### 4.2. Dùng chung mọi loại Tài khoản (9)

| Method  | Path                    | Auth                         | Use-case                | Ghi chú                                                                                                                                                                                                                         |
| ------- | ----------------------- | ---------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`  | `/auth/login`           | —, header `X-Client-Surface` | US-502, US-1202         | Body `{ email, password }`. Không khoá Tài khoản; chỉ rate limit (BR-AUTH-07)                                                                                                                                                   |
| `POST`  | `/auth/forgot-password` | —                            | US-503, US-1203         | Luôn cùng một phản hồi. Server chọn link storefront (`FRONTEND_URL`) hay CMS (`CMS_URL`) theo loại Tài khoản                                                                                                                    |
| `POST`  | `/auth/set-password`    | —                            | US-501, US-1201, US-503 | Body `{ token, password }`. Một endpoint cho Link kích hoạt, Lời mời và link đặt lại; server tra loại token để chạy đúng hiệu ứng. Token chỉ được kiểm ở đây, không có API kiểm token riêng. Thành công thì cấp phiên như login |
| `POST`  | `/auth/refresh`         | cookie refresh               | —                       | Xoay vòng refresh token (BR-AUTH-05)                                                                                                                                                                                            |
| `POST`  | `/auth/logout`          | Đăng nhập                    | US-508, US-1205         | Thu hồi phiên của thiết bị này                                                                                                                                                                                                  |
| `POST`  | `/auth/logout-all`      | Đăng nhập                    | US-508, US-1205         | Thu hồi mọi phiên (BR-AUTH-06)                                                                                                                                                                                                  |
| `GET`   | `/me`                   | Đăng nhập                    | —                       | Tài khoản đang đăng nhập; Tài khoản nội bộ có thêm Vai trò và Quyền                                                                                                                                                             |
| `PATCH` | `/me`                   | Đăng nhập                    | US-506, US-1204         | Họ tên. Khách hàng có thêm số điện thoại và ngôn ngữ. Không sửa email                                                                                                                                                           |
| `PUT`   | `/me/password`          | Đăng nhập                    | US-507, US-1204         | Body `{ currentPassword, newPassword }`. Thu hồi mọi phiên khác, trả cặp token mới cho phiên đang dùng (BR-AUTH-06)                                                                                                             |

### 4.3. Chỉ storefront (3)

| Method | Path                      | Auth                         | Use-case | Ghi chú                                                                                                                                                                 |
| ------ | ------------------------- | ---------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/auth/register`          | —                            | US-501   | Body `{ email, fullName, consent, locale }`; `locale` (`vi`/`en`) là ngôn ngữ storefront, thành ngôn ngữ email (BR-AUTH-10). Luôn cùng một phản hồi (BR-AUTH-01)        |
| `POST` | `/auth/resend-activation` | —                            | US-501   | Body `{ email }`. Luôn cùng một phản hồi                                                                                                                                |
| `POST` | `/auth/google`            | —, header `X-Client-Surface` | US-502   | Body `{ idToken, consent?, locale? }`; `consent` bắt buộc khi email chưa có Tài khoản, `locale` dùng khi tạo Tài khoản (BR-AUTH-10). Header `backoffice` thì bị từ chối |

`/me/addresses` (4 route) chỉ cho Khách hàng, nằm ngoài phạm vi tài liệu này.

### 4.4. Chỉ back-office, chỉ Admin (7)

| Method  | Path                           | Use-case    | Ghi chú                                                                                     |
| ------- | ------------------------------ | ----------- | ------------------------------------------------------------------------------------------- |
| `GET`   | `/admin/staff`                 | US-1001 AC3 | Kèm trạng thái Tài khoản và trạng thái Lời mời; chưa có họ tên thì client hiện email        |
| `GET`   | `/admin/staff/:id`             | US-1001     |                                                                                             |
| `POST`  | `/admin/staff`                 | US-1001 AC1 | Mời. Body chỉ `{ email }`. Email đã dùng thì `409`                                          |
| `POST`  | `/admin/staff/:id/invitations` | US-1001 AC4 | Gửi lại Lời mời; Lời mời cũ hết hiệu lực                                                    |
| `PATCH` | `/admin/staff/:id`             | US-1001 AC5 | `{ fullName?, email? }`. Đổi email thì về Chờ kích hoạt, thu hồi mọi phiên, gửi Lời mời mới |
| `POST`  | `/admin/staff/:id/disable`     | US-1001 AC6 | Thu hồi mọi phiên ngay                                                                      |
| `POST`  | `/admin/staff/:id/enable`      | US-1001 AC6 | Đã có mật khẩu thì về Hoạt động; chưa có thì về Chờ kích hoạt                               |

### 4.5. Gỡ bỏ so với code hiện tại (Breaking Change)

| Route hiện tại                                                                                       | Thay bằng                      |
| ---------------------------------------------------------------------------------------------------- | ------------------------------ |
| `POST /auth/verify-email`                                                                            | `POST /auth/set-password`      |
| `POST /auth/resend-verification`                                                                     | `POST /auth/resend-activation` |
| `POST /auth/reset-password`                                                                          | `POST /auth/set-password`      |
| `GET /auth/me`                                                                                       | `GET /me`                      |
| 9 route Vai trò: `/admin/permissions`, `/admin/roles*`, `/admin/internal-accounts/:accountId/roles*` | Không thay (ADR 0022)          |

Theo [workspace.md](../../../agents/workspace.md), Breaking Change tăng số minor của Contract Version; CMS và Storefront sửa trên PR bump `chore/contract-openapi-v*`. Không giữ route cũ song song, không tạo `/v2`.

Hồ sơ (`/me`) thuộc `identity` vì dùng cho mọi loại Tài khoản. `/me/addresses` là trách nhiệm mục tiêu của module `customer` trong tương lai.

### 4.6. Back-office, Quản lý shop và Admin: Khách hàng (4)

Use-case ở [business/08](../../business/08-customer-account.md), US-1301 và US-1302. Thêm route, không phải Breaking Change. Nằm trong `identity` vì cùng ghi `users` và cùng luật thu hồi phiên; chuyển sang module `customer` khi module đó được tạo.

| Method | Path                           | Use-case    | Ghi chú                                                                                                                                                    |
| ------ | ------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/admin/customers`             | US-1301 AC1 | Phân trang; `q` tìm theo email hoặc số điện thoại; lọc `status`. Tìm theo số điện thoại thì ghi lịch sử truy cập (CMP-07, Ticket 36); theo email thì không |
| `GET`  | `/admin/customers/:id`         | US-1301 AC2 | Hồ sơ, Trạng thái, cách đăng nhập, đơn đã gắn, lý do khoá gần nhất. Không trả sổ địa chỉ. Ghi lịch sử truy cập khi có (CMP-07, Ticket 36)                  |
| `POST` | `/admin/customers/:id/disable` | US-1302 AC1 | Body `{ reason }` bắt buộc. Một transaction: Vô hiệu hoá, `session_version += 1`, thu hồi refresh token và token email còn hạn, ghi audit                  |
| `POST` | `/admin/customers/:id/enable`  | US-1302 AC5 | Có mật khẩu hoặc `google_subject` thì về Hoạt động, không thì về Chờ kích hoạt. Ghi audit                                                                  |

Tài khoản Đã ẩn danh: `disable` và `enable` trả `409`. `:id` không phải Khách hàng: `404`.

## 5. Luồng mục tiêu (chưa đồng nghĩa đã triển khai)

### 5.1. Đăng ký và xác thực email (mục tiêu)

Tạo `users` (`customer`, chưa xác thực) → token xác thực → outbox `identity.email-verification-requested`. Xác thực xong → `email_verified_at`, outbox `identity.email-verified` (consumer: `ordering` gắn đơn vãng lai cùng email, BR-ORD-08).

### 5.2. Đăng nhập Google (mục tiêu)

Email Google đã xác thực: có Tài khoản Khách hàng cùng email → liên kết và coi email là đã xác thực (phát `identity.email-verified` nếu trước đó chưa); email thuộc Tài khoản nội bộ → từ chối bằng lỗi chung; chưa có → tạo Tài khoản.

### 5.3. Vô hiệu hoá Staff (mục tiêu)

Trong một transaction: `status=disabled`, `session_version += 1`, thu hồi mọi refresh token, ghi audit. Guard so `session_version` trong access token với giá trị hiện tại ở mỗi request ([05-auth-security](../05-auth-security.md) §5) → phiên cũ mất hiệu lực ngay (US-1001 AC1). Đổi/đặt lại mật khẩu cũng tăng `session_version`.

### 5.3b. Vai trò, Quyền và gán Vai trò (`identity/access/`) (mục tiêu)

`AccessService` (export từ `IdentityModule`): liệt kê Quyền theo nhóm, CRUD Vai trò, gán/gỡ Vai trò cho Tài khoản nội bộ (`/admin/permissions`, `/admin/roles`, `/admin/internal-accounts/:accountId/roles/:roleId`). Gán/gỡ Vai trò, đổi Quyền hoặc tên Vai trò đang được gán: một transaction gồm thay đổi + `session_version += 1` + thu hồi refresh token của mọi tài khoản bị ảnh hưởng + audit (`/auth/refresh` không so `session_version`, nên phải thu hồi token).

Bất biến: Vai trò `Admin` read-only (luôn bằng toàn bộ enum), chỉ một tài khoản giữ, không xoá được; Vai trò hệ thống (`Admin`, `Staff`) không xoá, không đổi tên; Admin active duy nhất không bị vô hiệu hoá hay gỡ Vai trò `Admin`. Xoá Vai trò còn đang được gán bị từ chối (409), không cascade.

### 5.4. Tạo Admin bằng CLI (mục tiêu)

```bash
npm run cli -- create-admin --email admin@example.com
```

- Entrypoint riêng `src/cli.ts` dùng **nest-commander**, khởi tạo Nest application context (không mở HTTP server). Lệnh **không** có endpoint HTTP tương ứng (US-1001 AC3).
- Hỏi mật khẩu qua prompt ẩn (hoặc đọc từ biến môi trường khi chạy trong CI/ops), kiểm tra email chưa thuộc Tài khoản nào (US-1001 AC1), tạo `users` với `role=admin`, `email_verified_at=now`, ghi `audit_logs` với `actor_user_id = null` (hệ thống — schema không có actor `cli`), `action = 'admin.create'`.
- Chạy được trong container production bằng `node dist/cli.js create-admin`.

## 6. Sự kiện mục tiêu

| Phát                                                                                                    | Nghe |
| ------------------------------------------------------------------------------------------------------- | ---- |
| `identity.email-verification-requested`, `identity.password-reset-requested`, `identity.email-verified` | —    |

## 7. Job mục tiêu

| Job               | Tần suất | Hành vi                                                                |
| ----------------- | -------- | ---------------------------------------------------------------------- |
| Dọn token hết hạn | Mỗi ngày | Xoá refresh/reset/verification token và `guest_order_sessions` quá hạn |

## 8. Bao phủ mục tiêu

US-501–506, US-1001; business/02 §1–2, §4; ADR 0005, ADR 0011.

## 9. Câu hỏi mở của thiết kế mục tiêu

- Thời hạn access token và refresh token cụ thể (đề xuất 15 phút / 30 ngày) — chưa có trong business.

## 10. Hiện trạng triển khai (as-built)

### 10.1. Ranh giới và hành vi hiện tại

- `src/modules/identity/**` hiện thực tài khoản, đăng nhập/xác thực, khôi phục mật khẩu, hồ sơ tài khoản đọc, quản lý Staff và RBAC cho tài khoản nội bộ. Tài khoản Khách hàng vẫn là loại tài khoản trong identity; đây không phải module Customer.
- Hiện có `POST /auth/register`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/logout`, `/auth/logout-all`, `GET /auth/me`; storefront `GET /me`, `PATCH /me` và `GET`/`POST /me/addresses`, `PATCH`/`DELETE /me/addresses/:addressId` (`me.controller.ts`). Prefix triển khai cấu hình trong ứng dụng là `/api/v1`.
- Quản lý Staff hiện có `GET /admin/staff`, `GET /admin/staff/:id`, `POST /admin/staff`, `PATCH /admin/staff/:id`, `POST /admin/staff/:id/disable` và `/enable`. Quản lý quyền/vai trò hiện có `/admin/permissions`, CRUD `/admin/roles` và `PUT`/`DELETE /admin/internal-accounts/:accountId/roles/:roleId` để gán/gỡ vai trò.
- Đăng ký tạo tài khoản Customer chưa xác minh và mã email 6 chữ số; xác thực email giới hạn 5 lần thử sai cho mỗi mã, hết hạn sau 10 phút. Gửi email là best-effort sau khi ghi dữ liệu. Đăng nhập cần mật khẩu hợp lệ, tài khoản đang hoạt động và email đã xác minh; access JWT mang các claim vai trò/quyền và `sessionVersion`. Refresh token được xoay vòng, lưu hash; phát hiện dùng lại sẽ thu hồi các refresh token còn hoạt động. Đặt lại mật khẩu thu hồi refresh token.
- Hồ sơ Customer: `GET /me` trả `id`, `email`, `fullName`, `phone`, `interfaceLocale`, `emailLocale`; `PATCH /me` sửa `fullName`, `phone`, `interfaceLocale`, `emailLocale` (`vi`/`en`). Sổ địa chỉ: CRUD `/me/addresses` trên bảng `customer_addresses`; đặt `isDefault` thì bỏ mặc định của địa chỉ khác trong cùng giao dịch; địa chỉ không thuộc người gọi → 404. Mọi route `/me*` dùng `@AuthorizeAccountType('CUSTOMER')`. Bảng, cột `users.interface_locale`, `email_locale`, `google_subject` đến từ migration `20261122190000_customer_profile_addresses`. Chưa có module `customer`; phần này nằm trong `identity` ([Ticket 57](../../../supporting/plan/tasks/todo/57-users-table-ownership/spec.md)).
- Đăng nhập Google: `POST /auth/google` nhận Google ID token, kiểm bằng `OAuth2Client.verifyIdToken` với `audience` = `GOOGLE_CLIENT_ID` (`google-oauth-identity.verifier.ts`); thiếu biến → 401. Liên kết lưu ở cột `users.google_subject`, không có bảng `user_auth_providers`. Email chưa có Tài khoản → tạo Customer đã xác thực email; email thuộc Tài khoản không phải `CUSTOMER` hoặc không `ACTIVE` → 401 lỗi chung; Customer chưa xác thực email → 401 `Email is not verified` (khác §5.2, nơi thiết kế mục tiêu liên kết và coi email là đã xác thực).
- Outbox và sự kiện email trong §§5–6, phiên khách vãng lai và job dọn token là thiết kế mục tiêu, chưa có trong code. Việc tạo Admin bằng CLI không phải endpoint HTTP; tích hợp CLI nằm ngoài phạm vi file identity của kiểm kê này.
- Thời hạn access token hiện mặc định `15m`, refresh token `7d` (có thể cấu hình); mã xác thực email `10 phút`, password reset `1 giờ`. Vì vậy đề xuất `30 ngày` trong §9 là mục tiêu/chưa đồng nhất với mặc định triển khai.

### 10.2. Kiểm kê file triển khai

Các bảng dưới đây liệt kê toàn bộ **68 file TypeScript không phải test** trong `src/modules/identity/**`; file `*.spec.ts` không thuộc kiểm kê triển khai. Đường dẫn trong bảng tính từ `src/modules/identity/`. “Symbol công khai” nêu các class/type/DTO được export (hoặc controller endpoint); dependency chỉ liệt kê phụ thuộc đáng kể.

#### Module, authentication và profile

| File                                                    | Trách nhiệm hiện tại · symbol công khai                                                                                                 | Dependency đáng kể                                                                                                |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `identity.module.ts`                                    | Lắp ghép `IdentityModule`; đăng ký controllers/providers và export `AccessService`, `InternalAccountService`, `PassportModule`.         | Nest Config/JWT/Passport; `MailModule`, `AuditModule`; toàn bộ controller/service identity.                       |
| `auth/storefront/controllers/auth.controller.ts`        | `AuthController`: các endpoint register/verify/resend, login/Google/refresh, forgot/reset, auth-me, logout/logout-all.                  | Các service auth, `EmailThrottlerGuard`, `RefreshTokenCookie`, security decorators, DTO, Swagger.                 |
| `auth/presentation/refresh-token-cookie.ts`             | `RefreshTokenCookie`: đọc/đặt/xoá cookie HttpOnly chứa refresh token (path và TTL cố định).                                             | Config, `ms`, express `Request`/`Response`.                                                                       |
| `auth/storefront/controllers/me.controller.ts`          | `MeController`: `GET /me`, `PATCH /me` và CRUD địa chỉ giao hàng, chỉ CUSTOMER.                                                         | `AccountProfileService`, `AuthorizeAccountType`, `CurrentUser`, DTO.                                              |
| `auth/storefront/guards/email-throttler.guard.ts`       | `EmailThrottlerGuard`: giới hạn in-memory theo route và email/IP; dùng cho resend và forgot-password.                                   | Nest `CanActivate`/HTTP exception; không dùng throttler store dùng chung.                                         |
| `auth/domain/account.model.ts`                          | `Account`, `AccountType`, `NewAccount`, `LoginState`, `CustomerAddress`...: model thuần của tài khoản đăng nhập.                        | Không có.                                                                                                         |
| `auth/domain/auth-token.model.ts`                       | `EmailVerificationRecord`, `PasswordResetRecord`, `RefreshSession`: model token.                                                        | `Account`.                                                                                                        |
| `auth/domain/auth-rules.ts`                             | `MAX_VERIFY_ATTEMPTS`, `GENERIC_RESEND_MESSAGE`, `GENERIC_FORGOT_PASSWORD_MESSAGE`, `EMAIL_IN_USE_MESSAGE`.                             | Không có.                                                                                                         |
| `auth/application/ports/account.repository.ts`          | `AccountRepository`: port đọc/ghi `users` (phía đăng nhập) và `customer_addresses`.                                                     | Domain model của auth.                                                                                            |
| `auth/application/ports/auth-token.repository.ts`       | `AuthTokenRepository`: port đọc/ghi `refresh_tokens`, `email_verification_tokens`, `password_reset_tokens`.                             | Domain model của auth.                                                                                            |
| `auth/application/ports/google-identity.verifier.ts`    | `GoogleIdentityVerifier`, `GoogleIdentity`: port kiểm tra Google ID token.                                                              | Không có.                                                                                                         |
| `auth/application/auth.service.ts`                      | `AuthService`: phần công khai của auth cho feature khác (`revokeRefreshTokens`).                                                        | `AuthTokenRepository`.                                                                                            |
| `auth/application/registration.service.ts`              | `RegistrationService`: tạo Customer và code xác minh trong một giao dịch, gửi email best-effort sau commit.                             | `AccountRepository`, `PasswordService`, `TokenService`, `MailSender`, `TransactionRunner`.                        |
| `auth/application/email-verification.service.ts`        | `EmailVerificationService`: xác minh/resend code email với claim một lần và giới hạn thử.                                               | `AccountRepository`, `AuthTokenRepository`, `TokenService`, `MailSender`, `TransactionRunner`.                    |
| `auth/application/session.service.ts`                   | `SessionService`, `RefreshTokenResult`: login (khoá đăng nhập sai), refresh rotation, reuse detection, logout cá nhân/toàn bộ.          | `AccountRepository`, `AuthTokenRepository`, `PasswordService`, `TokenService`, `SessionIssuer`.                   |
| `auth/application/session-issuer.service.ts`            | `SessionIssuer`, `LoginResult`: ký access token (JWT) và cấp refresh token.                                                             | `JwtService`, `TokenService`, `AccessClaimsService`.                                                              |
| `auth/application/google-login.service.ts`              | `GoogleLoginService`: đăng nhập/tạo Customer bằng Google ID token.                                                                      | `AccountRepository`, `GoogleIdentityVerifier`, `PasswordService`, `SessionIssuer`, Config.                        |
| `auth/application/password-reset.service.ts`            | `PasswordResetService`: yêu cầu reset phản hồi chung; claim token, đổi mật khẩu và thu hồi phiên trong một giao dịch.                   | `AccountRepository`, `AuthTokenRepository`, `PasswordService`, `TokenService`, `MailSender`, `TransactionRunner`. |
| `auth/application/account-profile.service.ts`           | `AccountProfileService`, `MeView`, `CustomerProfile`: allow-list cho `GET /auth/me`, hồ sơ và địa chỉ Customer.                         | `AccountRepository`, `TransactionRunner`, `JwtPayload`.                                                           |
| `auth/application/access-claims.service.ts`             | `AccessClaimsService`, `AccessClaims`: roles/permissions cho token; Customer nhận mảng rỗng, còn lại hỏi `AccessService.resolveClaims`. | `AccessService` (feature access).                                                                                 |
| `auth/application/password.service.ts`                  | `PasswordService`: hash/verify argon2; cũng là adapter của `PasswordHasher` (internal-account) qua `useExisting`.                       | `argon2`.                                                                                                         |
| `auth/application/token.service.ts`                     | `TokenService`: sinh/hash mã xác minh, token reset và refresh; chỉ lưu hash, áp dụng TTL.                                               | Node crypto, `AuthTokenRepository`, `TransactionRunner`, Config, `ms`.                                            |
| `auth/application/send-best-effort.ts`                  | `sendBestEffort`: bắt lỗi gửi email và log, không làm request nghiệp vụ thất bại.                                                       | Kiểu `Logger` của Nest.                                                                                           |
| `auth/infrastructure/prisma-account.repository.ts`      | `PrismaAccountRepository`: adapter Prisma của `AccountRepository`; đổi P2002 trên `email` thành `ConflictError`.                        | `TransactionHost`, Prisma.                                                                                        |
| `auth/infrastructure/prisma-auth-token.repository.ts`   | `PrismaAuthTokenRepository`: adapter Prisma của `AuthTokenRepository`; mọi claim là conditional update.                                 | `TransactionHost`, Prisma.                                                                                        |
| `auth/infrastructure/google-oauth-identity.verifier.ts` | `GoogleOAuthIdentityVerifier`: adapter `OAuth2Client` của `GoogleIdentityVerifier`.                                                     | `google-auth-library`.                                                                                            |
| `auth/presentation/jwt.strategy.ts`                     | `JwtStrategy`: xác thực Bearer JWT, từ chối user không còn tồn tại, sai `sessionVersion` hoặc sai account type.                         | Passport JWT, Config, `AccountRepository`, `JwtPayload`.                                                          |

#### DTO authentication

| File                                                   | Trách nhiệm hiện tại · symbol công khai                                                                   | Dependency đáng kể                                      |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `auth/storefront/dto/register.dto.ts`                  | `RegisterDto`: validate email, mật khẩu mạnh, tên và điện thoại.                                          | Swagger, `class-validator`, `IsStrongPassword`.         |
| `auth/storefront/dto/register-response.dto.ts`         | `RegisterResponseDto`: response tạo account chỉ gồm id/email.                                             | Swagger.                                                |
| `auth/storefront/dto/login.dto.ts`                     | `LoginDto`: email và password đầu vào.                                                                    | Swagger, `class-validator`.                             |
| `auth/storefront/dto/login-response.dto.ts`            | `LoginResponseDto`: access token và user response; không trả refresh token trong body.                    | Swagger, `AuthUserResponseDto`.                         |
| `auth/storefront/dto/auth-user-response.dto.ts`        | `AuthUserResponseDto`, `MeResponseDto`: dữ liệu account đăng nhập; auth-me thêm roles/permissions từ JWT. | Swagger; `AccountType` (domain); security `Permission`. |
| `auth/storefront/dto/customer-profile-response.dto.ts` | `CustomerProfileResponseDto`: allow-list hồ sơ Customer đọc được hiện tại.                                | Swagger.                                                |
| `auth/storefront/dto/verify-email.dto.ts`              | `VerifyEmailDto`: email và code 6 chữ số.                                                                 | Swagger, `class-validator`.                             |
| `auth/storefront/dto/resend-verification.dto.ts`       | `ResendVerificationDto`: email xin gửi lại mã.                                                            | Swagger, `class-validator`.                             |
| `auth/storefront/dto/forgot-password.dto.ts`           | `ForgotPasswordDto`: email yêu cầu reset.                                                                 | Swagger, `class-validator`.                             |
| `auth/storefront/dto/reset-password.dto.ts`            | `ResetPasswordDto`: token, password mạnh và xác nhận khớp.                                                | Swagger, `class-validator`, `IsStrongPassword`.         |
| `auth/storefront/dto/message-response.dto.ts`          | `MessageResponseDto`: response thông điệp dùng chung.                                                     | Swagger.                                                |
| `auth/storefront/dto/refresh-response.dto.ts`          | `RefreshResponseDto`: access token; refresh token mới đi qua cookie.                                      | Swagger.                                                |

#### Tài khoản nội bộ và phân quyền

| File                                                           | Trách nhiệm hiện tại · symbol công khai                                                                                                                                                                                                                                                                                                                                         | Dependency đáng kể                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `internal-account/admin/controllers/admin-staff.controller.ts` | `AdminStaffController`: list/detail/create/rename/disable/enable Staff, được bảo vệ bằng permission.                                                                                                                                                                                                                                                                            | `InternalAccountService`, permission decorator/enum, pagination, Staff DTOs, Swagger.              |
| `internal-account/application/internal-account.service.ts`     | `InternalAccountService`, `CreateInternalAccountInput`, `EMAIL_IN_USE_MESSAGE`: tạo tài khoản nội bộ và quản lý Staff; transaction audit, session invalidation khi disable, bảo vệ Admin duy nhất.                                                                                                                                                                              | Port `StaffAccountRepository`, `PasswordHasher`, `AuditLog`, `TransactionRunner`, `AccessService`. |
| `internal-account/admin/dto/create-staff.dto.ts`               | `CreateStaffDto`: email, tên và mật khẩu ban đầu hợp lệ.                                                                                                                                                                                                                                                                                                                        | Swagger, `class-transformer`, `class-validator`, `IsStrongPassword`.                               |
| `internal-account/admin/dto/update-staff.dto.ts`               | `UpdateStaffDto`: tên Staff đã trim/validate.                                                                                                                                                                                                                                                                                                                                   | Swagger, `class-transformer`, `class-validator`.                                                   |
| `internal-account/admin/dto/staff-response.dto.ts`             | `StaffResponseDto`: thông tin Staff, trạng thái và vai trò.                                                                                                                                                                                                                                                                                                                     | Swagger, `AccountStatus`, `RoleSummaryResponseDto`.                                                |
| `internal-account/admin/dto/paginated-staff-response.dto.ts`   | `PaginatedStaffResponseDto`: danh sách Staff phân trang.                                                                                                                                                                                                                                                                                                                        | Swagger, `PaginationMetaDto`, `StaffResponseDto`.                                                  |
| `access/admin/controllers/admin-role.controller.ts`            | `AdminRoleController`: liệt kê permissions, CRUD roles, xem/gán/gỡ roles tài khoản nội bộ.                                                                                                                                                                                                                                                                                      | `AccessService`, permission/current-user security, pagination, role DTOs, Swagger.                 |
| `access/application/access.service.ts`                         | `AccessService`; lỗi export `ROLE_NOT_FOUND`, `ACCOUNT_NOT_FOUND`, `ROLE_NAME_IN_USE`, `ADMIN_ROLE_READ_ONLY`, `SYSTEM_ROLE_NOT_RENAMEABLE`, `SYSTEM_ROLE_NOT_DELETABLE`, `ADMIN_ROLE_ALREADY_ASSIGNED`, `SOLE_ADMIN_KEEPS_ROLE`, `SOLE_ADMIN_NOT_DISABLED`: RBAC CRUD, kiểm tra bất biến Admin/system roles, audit và kết thúc phiên trong transaction khi quyền hiệu lực đổi. | Port `RoleRepository`, `AuditLog`, `TransactionRunner`, permission enum.                           |
| `access/admin/dto/create-role.dto.ts`                          | `CreateRoleDto`: tên/mô tả/quyền của role mới; loại bỏ trùng quyền và validate enum.                                                                                                                                                                                                                                                                                            | Swagger, `class-transformer`, `class-validator`, `Permission`.                                     |
| `access/admin/dto/update-role.dto.ts`                          | `UpdateRoleDto`: các trường cập nhật tùy chọn của role.                                                                                                                                                                                                                                                                                                                         | Swagger `PartialType`, `CreateRoleDto`.                                                            |
| `access/admin/dto/role-response.dto.ts`                        | `RoleResponseDto`, `PaginatedRoleResponseDto`: role, quyền, số tài khoản và metadata phân trang.                                                                                                                                                                                                                                                                                | Swagger, `Permission`, `PaginationMetaDto`.                                                        |
| `access/admin/dto/permission-group-response.dto.ts`            | `PermissionGroupResponseDto`: nhóm permission theo prefix.                                                                                                                                                                                                                                                                                                                      | Swagger, `Permission`.                                                                             |
| `access/admin/dto/account-roles-response.dto.ts`               | `RoleSummaryResponseDto`, `AccountRolesResponseDto`: vai trò được gán cho một tài khoản.                                                                                                                                                                                                                                                                                        | Swagger.                                                                                           |

### 10.3. Kiểm kê test

Liệt kê các unit spec trong identity, E2E quản trị identity, E2E storefront auth và E2E CLI create-admin theo phạm vi yêu cầu. Mỗi mô tả nêu trọng tâm được kiểm tra trong file.

#### Unit specs

| File                                                                                 | Mục đích                                                                                                                                  |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/identity/auth/storefront/guards/email-throttler.guard.spec.ts`          | Giới hạn theo email và route, trả 429 khi vượt ngưỡng, fallback theo IP nếu thiếu email.                                                  |
| `src/modules/identity/auth/application/password.service.spec.ts`                     | Hash mật khẩu với salt và xác minh đúng/sai mật khẩu.                                                                                     |
| `src/modules/identity/auth/application/token.service.spec.ts`                        | Sinh và lưu hash token email/reset/refresh; xóa token cũ, transaction khi tạo verification token và TTL cấu hình.                         |
| `src/modules/identity/auth/application/account-profile.service.spec.ts`              | Ánh xạ `GET /auth/me` sang allow-list, không lộ `passwordHash`.                                                                           |
| `src/modules/identity/auth/application/password-reset.service.spec.ts`               | Phản hồi chung forgot-password; reset token hợp lệ/hết hạn/đã dùng, race claim, đổi password và thu hồi mọi refresh token.                |
| `src/modules/identity/auth/application/registration.service.spec.ts`                 | Đăng ký/duplicate email, transaction và gửi email best-effort; xác minh code, giới hạn lần thử, replay/race và resend với phản hồi chung. |
| `src/modules/identity/auth/application/session.service.spec.ts`                      | Login và lỗi thông tin xác thực/trạng thái; refresh rotation, reuse/race; logout một phiên hoặc mọi phiên.                                |
| `src/modules/identity/auth/presentation/jwt.strategy.spec.ts`                        | Chấp nhận `sessionVersion` hiện hành và từ chối version cũ hoặc user không tồn tại.                                                       |
| `src/modules/identity/internal-account/application/internal-account.service.spec.ts` | Tạo tài khoản nội bộ/audit/duplicate email; quản lý Staff, phân trang, rename, disable/enable và vô hiệu phiên.                           |

#### E2E quản trị identity

| File                                          | Mục đích                                                                                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/admin/identity/admin-staff.e2e-spec.ts` | Phân quyền ADMIN/STAFF/CUSTOMER; tạo, liệt kê, rename, disable/enable Staff; kiểm tra audit, đăng nhập, email trùng và chính sách mật khẩu. |
| `test/admin/identity/roles.e2e-spec.ts`       | Phân tách bốn actor, chặn STAFF khỏi thao tác catalog dành cho ADMIN, xác nhận Admin qua role guard và từ chối JWT payload legacy.          |

#### E2E storefront auth

| File                                                        | Mục đích                                                                                                                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `test/storefront/auth/auth-forgot-password.e2e-spec.ts`     | Phản hồi chung cho email tồn tại/không tồn tại, token reset chỉ còn một token hợp lệ và validate email.                              |
| `test/storefront/auth/auth-login.e2e-spec.ts`               | Login thành công và refresh cookie; lỗi 401 không phân biệt email/sai mật khẩu; chặn account disabled/chưa verify và validate input. |
| `test/storefront/auth/auth-logout.e2e-spec.ts`              | Yêu cầu access token; logout thu hồi đúng session, logout-all thu hồi mọi session của user mà không ảnh hưởng user khác.             |
| `test/storefront/auth/auth-me.e2e-spec.ts`                  | Bảo vệ `GET /auth/me` khi thiếu/sai token và chỉ trả dữ liệu user allow-list khi hợp lệ.                                             |
| `test/storefront/auth/auth-rate-limiting.e2e-spec.ts`       | Hạn mức login theo IP, forgot-password theo email và giới hạn global cho route mặc định.                                             |
| `test/storefront/auth/auth-refresh.e2e-spec.ts`             | Cookie refresh bắt buộc, token hết hạn/reuse, xoay token và xử lý hai request đồng thời.                                             |
| `test/storefront/auth/auth-register.e2e-spec.ts`            | Tạo account và response allow-list; email trùng, input/mật khẩu sai và field ngoài schema.                                           |
| `test/storefront/auth/auth-register-flow.e2e-spec.ts`       | Luồng đăng ký đến xác minh mã email, cùng các lỗi email trùng, input sai và code sai.                                                |
| `test/storefront/auth/auth-resend-verification.e2e-spec.ts` | Cấp lại token cho account chưa verify; phản hồi chung cho email không tồn tại/đã verify và validate email.                           |
| `test/storefront/auth/auth-reset-password.e2e-spec.ts`      | Reset password, thu hồi session và login bằng mật khẩu mới; token invalid/replay/expired, xác nhận/mật khẩu yếu và race.             |
| `test/storefront/auth/auth-verify-email.e2e-spec.ts`        | Xác minh email; lỗi email/code, replay/expiry/format, khóa sau số lần đoán tối đa và race.                                           |

#### E2E CLI

| File                                       | Mục đích                                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `test/system/cli-create-admin.e2e-spec.ts` | Tạo Admin từ CLI và audit; từ chối email đã dùng, mật khẩu yếu/xác nhận lệch và thiếu tham số bắt buộc. |

### 10.4. Khoảng trống phạm vi

- Chưa có module Customer; hồ sơ và sổ địa chỉ Customer đang nằm trong `src/modules/identity/**` (§10.1). Tách sang module `customer` là việc tương lai ([Ticket 57](../../../supporting/plan/tasks/todo/57-users-table-ownership/spec.md)).
- Outbox/sự kiện nghiệp vụ, phiên guest và job dọn token chỉ có trong thiết kế mục tiêu ở tài liệu này; các file identity được kiểm kê không triển khai chúng.
- Kiểm kê test chỉ gồm các file được liệt kê ở §10.3; không đánh giá schema/migration, triển khai CLI hay các module khác. Các test dùng chung về mail/health/metrics và test catalog không được lặp lại ở đây.
