# 05. Xác thực, phân quyền và bảo mật

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [business/02](../business/02-actors-permissions.md), [business/03](../business/03-user-stories.md) E5 và E12, [business/04](../business/04-business-rules.md) `BR-AUTH-*`, [business/06](../business/06-compliance.md), [business/07](../business/07-identity-access.md). Quyết định: [ADR 0005](../adr/0005-four-actor-authorization-model.md), [ADR 0011](../adr/0011-guest-identity-by-order-code-and-phone.md), [ADR 0021](../adr/0021-rbac-permissions-per-route.md), [ADR 0022](../adr/0022-two-fixed-roles-and-link-based-activation.md). Code hiện tại còn khác các mục 2, 3 ở nhiều điểm: xem mục 9.2.

## 1. Các lớp bảo mật

```text
Internet → CDN/WAF → Load balancer (TLS) → Rate limiting → Xác thực → Phân quyền
        → Validate input (DTO) → Business logic → PostgreSQL
```

Control bắt buộc: HTTPS, hash mật khẩu (argon2/bcrypt), access token ngắn hạn, refresh token xoay vòng có thể thu hồi, validate input, CORS theo whitelist, cookie `HttpOnly; Secure; SameSite`, query tham số hoá (Prisma), chữ ký webhook, audit log, secret ngoài source code.

## 2. Xác thực

Áp dụng cho Khách hàng (storefront) và Tài khoản nội bộ (back-office). Quy tắc nghiệp vụ ở `BR-AUTH-*`; bảng này ghi cách hiện thực.

| Luồng                     | Cách hiện thực                                                                                                                                                                                                                                                                                                                                                                                                           | Nguồn                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Đăng ký Khách hàng        | Body gồm email, họ tên, đồng ý (bắt buộc `true`). Tạo User trạng thái Chờ kích hoạt, **không có mật khẩu**, ghi bằng chứng đồng ý trong cùng transaction. Mọi request hợp lệ về định dạng trả **cùng một phản hồi**                                                                                                                                                                                                      | US-501, CMP-01/02, BR-AUTH-01 |
| Link kích hoạt và Lời mời | Token ngẫu nhiên, chỉ lưu hash, dùng một lần, hết hạn 24 giờ. Tạo token mới thì thu hồi token cũ cùng loại của User. Đặt mật khẩu từ token: ghi hash mật khẩu, `email_verified_at`, trạng thái Hoạt động, gắn đơn vãng lai cùng email (Khách hàng), rồi cấp phiên ngay                                                                                                                                                   | BR-AUTH-02, BR-ORD-08         |
| Mời Quản lý shop          | Chỉ Admin. Body chỉ có email; họ tên để trống tới khi người dùng tự cập nhật. Đổi email: xoá hash mật khẩu, tăng `session_version`, thu hồi refresh token, về Chờ kích hoạt, gửi Lời mời mới — trong một transaction                                                                                                                                                                                                     | US-1001, US-1201              |
| Đăng nhập Google          | Chỉ storefront. Email mới → hỏi đồng ý rồi tạo Khách hàng Hoạt động. Email của Khách hàng Chờ kích hoạt → liên kết, chuyển Hoạt động, thu hồi Link kích hoạt. Email của Tài khoản nội bộ hoặc Đã ẩn danh → lỗi chung                                                                                                                                                                                                     | US-502                        |
| Đăng nhập email/mật khẩu  | Một `POST /auth/login` cho cả hai bề mặt. Client khai bề mặt bằng header `X-Client-Surface` (`storefront` hoặc `backoffice`); server từ chối loại Tài khoản không khớp bằng **cùng lỗi** với sai mật khẩu, không để client tự lọc theo `role` trả về. Header chỉ bắt buộc ở login và Google ([modules/identity.md §4.1](./modules/identity.md#41-header-x-client-surface)). Không khoá Tài khoản; chỉ rate limit (mục 7) | BR-AUTH-07, BR-AUTH-08        |
| Quên mật khẩu             | Luôn trả "Nếu email tồn tại…". Hoạt động → link đặt lại 1 lần, 1 giờ. Khách hàng Chờ kích hoạt → Link kích hoạt mới. Còn lại không gửi gì. Đặt lại thành công thì thu hồi mọi phiên                                                                                                                                                                                                                                      | US-503, US-1203, BR-AUTH-04   |
| Đổi mật khẩu              | **Một endpoint** cho mọi loại Tài khoản, cần mật khẩu hiện tại. Tăng `session_version`, thu hồi mọi refresh token khác, rồi cấp lại cặp token cho phiên đang dùng                                                                                                                                                                                                                                                        | US-507, US-1204, BR-AUTH-06   |
| Đăng xuất                 | `logout` thu hồi refresh token của thiết bị này; `logout-all` tăng `session_version` và thu hồi mọi refresh token                                                                                                                                                                                                                                                                                                        | US-508, US-1205               |

**Token:** access token JWT ngắn hạn (khoảng 15 phút); refresh token ngẫu nhiên, chỉ lưu hash, xoay vòng mỗi lần dùng, mỗi lần xoay cấp hạn mới 7 ngày (`REFRESH_TOKEN_TTL`, BR-AUTH-05); dùng lại một refresh token đã xoay thì thu hồi cả chuỗi (phát hiện token bị lộ). Mỗi thiết bị một phiên.

## 3. Vai trò và phân quyền

Theo [ADR 0022](../adr/0022-two-fixed-roles-and-link-based-activation.md): back-office có **hai Vai trò cố định**, Admin và Quản lý shop (`STAFF`); mỗi Tài khoản nội bộ có đúng một Vai trò, không có API tạo, sửa, xoá hay gán Vai trò. Hệ thống có đúng một Admin, tạo bằng CLI `npm run cli -- create-admin` (entrypoint riêng `src/cli.ts`, nest-commander, không mở qua HTTP — xem [modules/identity.md](./modules/identity.md) §5.4); lệnh từ chối khi đã có Admin.

- Mỗi route back-office vẫn khai báo **tường minh** Quyền cần có (`@Authorize(Permission.CATALOG_PRODUCT_VIEW)`, `src/security/authorization/permissions/`); Tài khoản phải có **mọi** Quyền khai báo. Quyền của mỗi Vai trò là hằng số trong code (`ADMIN_ROLE_PERMISSIONS` = toàn bộ enum, `STAFF_ROLE_PERMISSIONS` theo ma trận [business/02 §3.2](../business/02-actors-permissions.md)), đưa vào access token lúc login/refresh. Route chỉ cho một loại tài khoản (Khách hàng) dùng `@AuthorizeAccountType` (`src/security/authorization/account-type/`).
- Guard thứ tự: `AuthGuard` (401) → `PermissionsGuard` (403) → kiểm tra sở hữu tài nguyên trong service (đơn của chính mình).
- Ma trận quyền chi tiết: [business/02 §3](../business/02-actors-permissions.md).

## 4. Phiên truy cập đơn của Khách vãng lai

Theo ADR 0011:

- Giỏ vãng lai gắn cookie ngẫu nhiên (chỉ lưu hash ở server), hết hạn sau 30 ngày không hoạt động.
- Đặt đơn xong, server cấp một **phiên truy cập đơn** 30 phút gắn với đúng Mã đơn đó (cookie `HttpOnly`).
- Tra cứu bằng **Mã đơn + số điện thoại** khớp nhau cấp một phiên mới 30 phút. Sai bất kỳ trường nào → "Không tìm thấy đơn", không phân biệt nguyên nhân (US-401 AC2).
- Phiên vãng lai chỉ cho phép xem, thanh toán và huỷ đúng đơn đó.

## 5. Vô hiệu hoá Tài khoản và thu hồi phiên

Các sự kiện ở BR-AUTH-06 (đặt lại mật khẩu, đăng xuất mọi thiết bị, vô hiệu hoá Quản lý shop hoặc Khách hàng, Admin đổi email Quản lý shop) làm **mọi phiên mất hiệu lực ngay**; đổi mật khẩu thì cấp lại phiên đang dùng ngay sau khi thu hồi ([business/02 §4](../business/02-actors-permissions.md)):

- Mỗi User có `session_version`; access token mang version lúc cấp.
- Request có xác thực so version trong token với giá trị hiện tại (cache ngắn trong Redis, nguồn là PostgreSQL). Lệch → 401.
- Với route back-office, không xác minh được version (Redis và DB lỗi) thì **fail closed**.
- Đồng thời thu hồi toàn bộ refresh token của User.

## 6. Audit log

- Mọi thao tác **ghi** trên back-office lưu: người làm, thời điểm, đối tượng, giá trị trước và sau ([business/02 §4](../business/02-actors-permissions.md)).
- Mọi lượt Staff **xem** dữ liệu cá nhân Người mua (chi tiết Khách hàng, chi tiết Đơn, tìm đơn theo SĐT) được ghi; mở danh sách đơn thì không (CMP-07).
- Audit ghi trong cùng transaction với thay đổi nghiệp vụ; bảng chỉ thêm, không sửa/xoá qua ứng dụng.

## 7. Rate limiting, webhook, secret, dữ liệu cá nhân

**Rate limiting** (Redis, fail closed `503` khi Redis lỗi — [ADR 0008](../adr/0008-redis-outage-degrades-not-unready.md)):

| Endpoint                                 | Khoá giới hạn                         |
| ---------------------------------------- | ------------------------------------- |
| Đăng nhập                                | IP + email                            |
| Đăng ký, quên mật khẩu, gửi lại xác thực | IP + email                            |
| Tra cứu đơn vãng lai                     | **IP** — chống dò mã đơn (US-401 AC3) |
| Tính thử, đặt đơn                        | IP + giỏ                              |

Webhook (VNPay, MoMo, GHN) **không** bị rate limit chung và không cần Redis.

**Webhook:** xác minh chữ ký/HMAC của từng Cổng trước khi đọc nội dung; sai chữ ký → từ chối và ghi cảnh báo. Không bao giờ tin Return URL (BR-PAY-02). Chi tiết: [06-integrations.md](./06-integrations.md).

**Secret:** chỉ đọc qua biến môi trường được validate lúc khởi động; production lấy từ secret manager; không commit `.env`. Khoá webhook, khoá JWT, khoá HMAC log tách riêng và xoay vòng được.

**Dữ liệu cá nhân** ([business/06](../business/06-compliance.md)): không lưu thông tin thẻ/ví; lưu bằng chứng đồng ý (CMP-02); Yêu cầu xoá dữ liệu **ẩn danh** tên, SĐT, email, địa chỉ nhưng giữ dữ liệu kế toán (CMP-05), chạy như job nhiều bước có trạng thái `processing → completed`.

## 8. Logging và dữ liệu cá nhân

- Log có cấu trúc (JSON), kèm `requestId`. Chi tiết logger: [08-observability.md](./08-observability.md).
- **Che PII** trước khi ghi: email, số điện thoại, tên, địa chỉ, token, mật khẩu, header `Authorization`/`Cookie` và payload webhook thanh toán bị mask hoặc loại bỏ bằng một danh sách field tập trung.
- **IP chỉ ghi dạng HMAC** (khoá bí mật riêng) — vẫn so khớp được để điều tra gian lận/rate limit, nhưng không đọc ngược ra IP.
- Log ứng dụng **tự xoá sau 30 ngày** ([business/06 §5](../business/06-compliance.md)). Audit log và bằng chứng đồng ý không phải log ứng dụng và theo thời hạn lưu riêng.
- Chỉ log lỗi 5xx ở mức `error`; lỗi 4xx không log (theo convention error handling).

## 9. As-built inventory — security

Phần trên là chính sách mục tiêu. Mục này chỉ ghi thành phần xác thực/phân quyền dùng chung có trong source ngoài `src/modules/`; các flow nghiệp vụ trong IdentityModule không thuộc phạm vi inventory này. Tên file được kiểm tra trong source hiện tại; test liệt kê là phạm vi có test, không phải kết quả chạy test.

| File                                                                          | Trách nhiệm, ký hiệu chính và phụ thuộc đáng kể                                                                                                                                                                             |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/security/contracts/jwt-payload.ts`                                       | `JwtPayload`: `sub`, `email`, `role: AccountType`, `roles`, `permissions` và `sessionVersion`; phụ thuộc enum generated `AccountType` cùng `Permission`.                                                                    |
| `src/security/contracts/permission.enum.ts`                                   | `Permission`, `STAFF_ROLE_PERMISSIONS`, `ADMIN_ROLE_PERMISSIONS`; enum chứa nhóm catalog/pricing/administration hiện có, Admin map tới toàn enum. Chú thích code xác nhận chưa có `OPERATIONS_*` vì chưa có route vận hành. |
| `src/security/authentication/current-user.decorator.ts`                       | `CurrentUser` lấy `request.user` và cung cấp nó dưới dạng `JwtPayload` cho handler.                                                                                                                                         |
| `src/security/authentication/jwt-auth.guard.ts`                               | `JwtAuthGuard` là adapter `AuthGuard('jwt')` của Passport; token và claim được xác minh bởi strategy.                                                                                                                       |
| `src/security/authorization/account-type/account-type.guard.ts`               | `AccountTypeGuard` đọc metadata account type qua `Reflector` và chặn actor không thuộc nhóm yêu cầu; đây không phải kiểm tra quyền RBAC.                                                                                    |
| `src/security/authorization/account-type/authorize-account-type.decorator.ts` | `RequireAccountTypes` giữ metadata loại tài khoản; `AuthorizeAccountType()` ghép `JwtAuthGuard`, `AccountTypeGuard` và Swagger bearer cho route.                                                                            |
| `src/security/authorization/permissions/permissions.decorator.ts`             | `RequirePermissions` lưu danh sách quyền cần thiết làm metadata cho guard.                                                                                                                                                  |
| `src/security/authorization/permissions/permissions.guard.ts`                 | `PermissionsGuard` yêu cầu mọi quyền khai báo phải có trong JWT; phụ thuộc `JwtPayload`, `Permission` và Nest `Reflector`.                                                                                                  |
| `src/security/authorization/permissions/authorize.decorator.ts`               | `Authorize()` ghép JWT và permissions guards, cho phép metadata method ghi đè class và loại guard/bearer metadata lặp; dùng Nest metadata và Swagger.                                                                       |
| `src/security/authorization/ownership/owned-resource.decorator.ts`            | `OwnedResourceOptions` khai báo route param và callback `fetch(id, prisma)`; decorator đặt metadata cho guard.                                                                                                              |
| `src/security/authorization/ownership/ownership.guard.ts`                     | `OwnershipGuard` trả 404 khi thiếu resource, 403 khi sai chủ, cho phép đúng chủ và bỏ qua kiểm tra với `ADMIN`; phụ thuộc `PrismaService`, `Reflector`, `JwtPayload`. Không khẳng định mọi route đã wire guard này.         |
| `src/common/validation/is-strong-password.decorator.ts`                       | `IsStrongPassword()` định nghĩa policy mật khẩu được CLI và env validator tái sử dụng.                                                                                                                                      |
| `src/config/env.validation.ts`                                                | `validate()` yêu cầu `DATABASE_URL`, JWT secret tối thiểu 32 ký tự, bootstrap email/password và kiểm tra biến optional đang dùng; `ADMIN_BOOTSTRAP_PASSWORD` dùng policy mạnh.                                              |
| `src/cli.ts`                                                                  | CLI entrypoint; phân nhánh lệnh mà không khởi động HTTP server.                                                                                                                                                             |
| `src/cli/cli.module.ts`                                                       | `CliModule` wiring cấu hình, Prisma và `IdentityModule` cho command context.                                                                                                                                                |
| `src/cli/create-admin.command.ts`                                             | `CreateAdminCommand` validate input, gọi `InternalAccountService.create()` để tạo ADMIN với actor hệ thống.                                                                                                                 |
| `src/cli/password-prompt.ts`                                                  | `PasswordPrompt` đọc/xác nhận password không echo ra terminal.                                                                                                                                                              |
| `src/infrastructure/mail/mail.module.ts`                                      | `MailModule` đăng ký và export `MailService`.                                                                                                                                                                               |
| `src/infrastructure/mail/mail.service.ts`                                     | `MailService` gửi mã xác minh/link reset qua SMTP khi đủ cấu hình; nếu không có SMTP log thông báo dev do caller cung cấp, không log raw code/token. Phụ thuộc nodemailer/ConfigService.                                    |
| `src/app.module.ts`                                                           | Cài `ThrottlerModule` + `ThrottlerGuard` toàn cục với 20 request/phút và `AllExceptionsFilter`; đây là throttling tại app, không phải bằng chứng cho Redis-backed rate limiting.                                            |

Unit specs cross-cutting về security:

| File                                                                 | Phạm vi kiểm tra                                                                          |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `src/security/authorization/permissions/authorize.decorator.spec.ts` | Guard metadata, class/method override, bearer metadata và loại bỏ guard/bearer lặp.       |
| `src/security/authorization/permissions/permissions.guard.spec.ts`   | Metadata lookup, user thiếu, thiếu quyền và yêu cầu đủ mọi quyền.                         |
| `src/security/authorization/ownership/ownership.guard.spec.ts`       | Metadata vắng mặt, user thiếu, ADMIN bypass, resource không tồn tại, sai chủ và đúng chủ. |

E2E system/shared của runtime được liệt kê tại [02-modules.md §5.3](./02-modules.md#53-test-và-repository-entrypoints-liên-quan). E2E auth và CLI tạo tài khoản thuộc phạm vi identity; không lặp tại inventory cross-cutting này.

### 9.1 Target-only hoặc chưa được chứng minh ở phạm vi này

- Redis fail-closed, cache `session_version`, IP HMAC, mask PII tập trung và phiên vãng lai là yêu cầu/thiết kế mục tiêu, chưa có trong code. Rate limit hiện chạy trong bộ nhớ process ([03-api.md §1](./03-api.md#1-request-pipeline)).
- Đăng nhập Google đã có: `POST /auth/google` kiểm Google ID token bằng `google-auth-library` (`src/modules/identity/auth/infrastructure/google-oauth-identity.verifier.ts`), liên kết qua cột `users.google_subject`. Hành vi và chỗ khác thiết kế mục tiêu: [modules/identity.md §10.1](./modules/identity.md#101-ranh-giới-và-hành-vi-hiện-tại).
- Kiểm chữ ký VNPay/MoMo có code trong `src/modules/payment/infrastructure/` (`gateway-signature.ts`, `vnpay.gateway.ts`, `momo.gateway.ts`) nhưng chưa có route IPN/webhook nào gọi tới.
- `OwnedResource`/`OwnershipGuard` là building blocks có code và unit spec; không có căn cứ trong inventory này để khẳng định route nghiệp vụ nào đang áp dụng chúng.
- Sổ địa chỉ thuộc module `customer` trong target architecture. Hiện `customer_addresses` đã có (migration `20261122190000_customer_profile_addresses`, model trong `prisma/schema/identity.prisma`) và được quản lý bởi `identity` qua `GET`/`POST /me/addresses`, `PATCH`/`DELETE /me/addresses/:addressId`, cùng `PATCH /me` cho hồ sơ (`me.controller.ts`, chỉ `CUSTOMER`).

### 9.2 Code còn khác mục 2, 3 (theo ADR 0022)

Đến khi các Ticket theo ADR 0022 xong, code hiện tại vẫn chạy theo cách cũ. Đừng coi các mục 2, 3 là hành vi hiện tại ở những điểm sau:

- Đăng ký nhận mật khẩu và số điện thoại ngay (`RegisterDto`), không nhận đồng ý dữ liệu, nên **chưa lưu bằng chứng đồng ý** (CMP-01/02).
- Xác thực email bằng mã 6 chữ số, hạn 10 phút, tối đa 5 lần nhập sai (`token.service.ts`, `auth-rules.ts`), không phải Link kích hoạt.
- Admin tạo Staff kèm mật khẩu ban đầu (`CreateStaffDto.password`); chưa có Lời mời, chưa sửa được email Staff.
- Đăng nhập khoá Tài khoản 15 phút sau 5 lần sai (`session.service.ts`, các cột `failed_login_count`, `locked_until`, `lock_cycles_24h`).
- `POST /auth/login` chưa đọc `X-Client-Surface`; storefront tự lọc theo `role`, CMS tự chặn `CUSTOMER` bằng 403 riêng.
- Còn API và màn hình Vai trò tuỳ biến: `/admin/roles`, `/admin/internal-accounts/:accountId/roles` (`admin-role.controller.ts`), CMS `src/modules/roles/` và `InternalAccountRoles.vue`.
- Chưa có endpoint đổi mật khẩu (`PUT /me/password`); vẫn còn `verify-email`, `resend-verification`, `reset-password`, `GET /auth/me` và 9 route Vai trò ([modules/identity.md §4.5](./modules/identity.md#45-gỡ-bỏ-so-với-code-hiện-tại-breaking-change)).

## 10. Sơ đồ

### 10.1. C4 mức Container: xác thực

```mermaid
flowchart LR
    buyer(["👤 Người mua"])
    internal(["👤 Quản lý shop / Admin"])
    dev(["🛠 Dev"])

    subgraph sys["Hệ thống Fashion Store"]
        sf["Storefront<br/>Next.js · :3000"]
        cms["CMS back-office<br/>Vue + Nuxt UI · :3001"]
        be["Backend API<br/>NestJS · :8080<br/>module identity"]
        cli["CLI<br/>npm run cli -- create-admin"]
        db[("PostgreSQL<br/>users, tokens, consent, audit")]
        redis[("Redis<br/>rate limit, cache session_version")]
    end

    google["Google Identity<br/>(ID token)"]
    smtp["SMTP<br/>(Mailpit ở local)"]

    buyer -->|HTTPS| sf
    internal -->|HTTPS| cms
    sf -->|"/auth/* · cookie refresh HttpOnly"| be
    cms -->|"/auth/* · /admin/*"| be
    sf -.->|Google Sign-In| google
    be -->|xác minh ID token| google
    be -->|Link kích hoạt, Lời mời, link đặt lại| smtp
    be --> db
    be --> redis
    dev --> cli
    cli --> db
```

### 10.2. Đăng nhập, refresh, đăng xuất

```mermaid
sequenceDiagram
    participant C as Client (Storefront hoặc CMS)
    participant API as Backend /auth
    participant DB as PostgreSQL

    C->>API: POST /auth/login (email, mật khẩu) + header X-Client-Surface
    API->>DB: Tìm User theo email
    alt Không Hoạt động, sai mật khẩu, hoặc sai bề mặt
        API-->>C: 401 "Email hoặc mật khẩu không đúng"
    else Hợp lệ
        API->>DB: Lưu hash refresh token (hạn 7 ngày)
        API-->>C: access token (~15 phút) + cookie refresh HttpOnly
    end

    Note over C,API: Access token hết hạn
    C->>API: POST refresh (cookie)
    API->>DB: Thu hồi refresh token cũ, lưu token mới (hạn 7 ngày)
    API-->>C: access token mới + cookie mới

    C->>API: POST logout
    API->>DB: Thu hồi refresh token của thiết bị này
    C->>API: POST logout-all
    API->>DB: Tăng session_version, thu hồi mọi refresh token
```

### 10.3. Kích hoạt từ Link kích hoạt hoặc Lời mời

```mermaid
sequenceDiagram
    participant C as Client
    participant API as Backend
    participant DB as PostgreSQL
    participant M as SMTP

    Note over API,M: Lúc đăng ký (Khách hàng) hoặc lúc Admin mời (Quản lý shop)
    API->>DB: Tạo User Chờ kích hoạt, thu hồi token cũ cùng loại, lưu hash token mới (24 giờ)
    API->>M: Gửi link chứa token gốc

    C->>API: POST đặt mật khẩu (token, mật khẩu)
    API->>DB: Tìm token theo hash, kiểm chưa dùng, chưa hết hạn
    alt Token không còn hiệu lực
        API-->>C: 400 link không còn hiệu lực
    else Hợp lệ
        API->>DB: Một transaction: hash mật khẩu, email_verified_at, Hoạt động, đánh dấu token đã dùng, gắn đơn vãng lai (Khách hàng)
        API-->>C: Cấp phiên như đăng nhập
    end
```

### 10.4. Khoá Tài khoản Khách hàng (US-1302)

```mermaid
sequenceDiagram
    participant CMS as Back-office
    participant API as Backend
    participant DB as PostgreSQL
    participant R as Redis

    CMS->>API: POST /admin/customers/:id/disable { reason }
    API->>API: Kiểm Quyền của Quản lý shop hoặc Admin
    API->>DB: Một transaction: status Vô hiệu hoá, session_version += 1, thu hồi refresh token, thu hồi Link kích hoạt và link đặt lại còn hạn, ghi audit có lý do
    API->>R: Xoá cache session_version của User
    API-->>CMS: 200, Tài khoản Vô hiệu hoá

    Note over API: Request kế tiếp của Khách hàng
    API->>R: Đọc session_version (miss thì đọc DB)
    API-->>API: Lệch version trong access token → 401
    Note over API: Refresh token đã thu hồi → refresh cũng 401, storefront về Khách vãng lai
```
