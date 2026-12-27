# 05. Xác thực, phân quyền và bảo mật

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [business/02](../business/02-actors-permissions.md), [business/03](../business/03-user-stories.md) E5 và E12, [business/04](../business/04-business-rules.md) `BR-AUTH-*`, [business/06](../business/06-compliance.md), [business/07](../business/07-identity-access.md). Quyết định: [ADR 0005](../adr/0005-four-actor-authorization-model.md), [ADR 0021](../adr/0021-rbac-permissions-per-route.md), [ADR 0022](../adr/0022-two-fixed-roles-and-link-based-activation.md), [ADR 0027](../adr/0027-customer-account-required-to-buy.md) (supersedes ADR 0011). Code hiện tại còn khác ở nhiều điểm: xem mục 9.

## 1. Các lớp bảo mật

```text
Internet → CDN/WAF → Load balancer (TLS) → Rate limiting → Xác thực → Phân quyền
        → Validate input (DTO) → Business logic → PostgreSQL
```

Control bắt buộc: HTTPS, hash mật khẩu (argon2/bcrypt), access token ngắn hạn, refresh token xoay vòng có thể thu hồi, validate input, CORS theo whitelist, cookie `HttpOnly; Secure; SameSite`, query tham số hoá (Prisma), chữ ký webhook, audit log, secret ngoài source code.

## 2. Xác thực

Áp dụng cho Khách hàng (storefront) và Tài khoản nội bộ (back-office). Mỗi loại thông tin có một nơi giữ:

- Hành vi từng luồng (đăng ký, Link kích hoạt, Lời mời, Google, đăng nhập, quên/đổi mật khẩu, đăng xuất) và quy tắc `BR-AUTH-*`: [business/07 §3](../business/07-identity-access.md#3-luồng), [business/04](../business/04-business-rules.md).
- Route, body, header `X-Client-Surface` và luồng hiện thực của `auth`: [modules/auth.md §4–5](./modules/auth.md#4-api-thiết-kế-mục-tiêu); route Tài khoản của `user-profile`: [modules/user-profile.md §4](./modules/user-profile.md#4-api-thiết-kế-mục-tiêu).
- Cơ chế dùng chung (token, phiên, phân quyền, rate limit, log): tài liệu này.

**Token email** (Link kích hoạt, Lời mời, link đặt lại): ngẫu nhiên, chỉ lưu hash, dùng một lần; tạo token mới thì thu hồi token cũ cùng loại của User ([11-database.md `auth_email_tokens`](./11-database.md#auth_email_tokens)).

**Token phiên:** access token JWT ngắn hạn (khoảng 15 phút); refresh token ngẫu nhiên, chỉ lưu hash, xoay vòng mỗi lần dùng, mỗi lần xoay cấp hạn mới 7 ngày (`REFRESH_TOKEN_TTL`, BR-AUTH-05); dùng lại một refresh token đã xoay thì thu hồi cả chuỗi (phát hiện token bị lộ). Mỗi thiết bị một phiên.

Bù đồng ý cho Khách hàng Chờ kích hoạt thiếu bằng chứng (BR-AUTH-11, [ADR 0026](../adr/0026-auth-legacy-consent-and-coordinated-release.md)): [modules/auth.md §5.1–5.2](./modules/auth.md#51-đăng-ký-và-xác-thực-email-mục-tiêu).

## 3. Vai trò và phân quyền

Theo [ADR 0022](../adr/0022-two-fixed-roles-and-link-based-activation.md): back-office có **hai Vai trò cố định**, Admin và Quản lý shop (`STAFF`); mỗi Tài khoản nội bộ có đúng một Vai trò, không có API tạo, sửa, xoá hay gán Vai trò. Hệ thống có đúng một Admin, tạo bằng seed `npm run db:seed` từ `ADMIN_BOOTSTRAP_EMAIL`/`ADMIN_BOOTSTRAP_PASSWORD`, không mở qua HTTP và không có CLI ([modules/auth.md](./modules/auth.md) §5.5, [ADR 0023](../adr/0023-split-identity-into-auth-and-user-profile.md)); đã có Admin khác email thì seed bỏ qua ở production và chuyển Admin đó sang email bootstrap ở môi trường khác ([ADR 0031](../adr/0031-dev-seed-moves-admin-to-bootstrap-email.md)).

- Mỗi route back-office vẫn khai báo **tường minh** Quyền cần có (`@Authorize(Permission.CATALOG_PRODUCT_VIEW)`, `src/security/authorization/permissions/`); Tài khoản phải có **mọi** Quyền khai báo. Quyền của mỗi Vai trò là hằng số trong code (`src/security/contracts/role-permissions.ts`: `ADMIN_PERMISSIONS` = toàn bộ enum, `STAFF_PERMISSIONS` theo ma trận [business/02 §3.2](../business/02-actors-permissions.md)); guard tính Quyền từ loại Tài khoản ở mỗi request, access token không mang Quyền, client đọc Quyền từ `GET /auth/me`. Route chỉ cho một loại tài khoản (Khách hàng) dùng `@AuthorizeAccountType` (`src/security/authorization/account-type/`).
- Guard thứ tự: `AuthGuard` (401) → `PermissionsGuard` (403) → kiểm tra sở hữu tài nguyên trong service (đơn của chính mình).
- Ma trận quyền chi tiết: [business/02 §3](../business/02-actors-permissions.md).

## 4. Đơn hàng lịch sử chưa gắn Tài khoản

Đơn hàng lịch sử chưa gắn Tài khoản được giữ nguyên, không cấp phiên truy cập và không cho tra cứu storefront bằng Mã đơn + số điện thoại. Staff chỉ xử lý yêu cầu liên quan qua kênh hỗ trợ sau khi xác minh theo CMP-05.9; không gán các đơn vào Tài khoản và không gom hồ sơ chỉ dựa trên số điện thoại.

## 5. Vô hiệu hoá Tài khoản và thu hồi phiên

Các sự kiện ở BR-AUTH-06 (đặt lại mật khẩu, đăng xuất mọi thiết bị, vô hiệu hoá Quản lý shop hoặc Khách hàng, Admin đổi email Quản lý shop, ẩn danh Tài khoản) làm **mọi phiên mất hiệu lực ngay**; đổi mật khẩu thì cấp lại phiên đang dùng ngay sau khi thu hồi ([business/02 §4](../business/02-actors-permissions.md)):

- Mỗi User có `session_version`; access token mang version lúc cấp.
- Request có xác thực so version trong token với giá trị hiện tại (cache ngắn trong Redis, nguồn là PostgreSQL). Lệch → 401.
- Với route back-office, không xác minh được version (Redis và DB lỗi) thì **fail closed**.
- Đồng thời thu hồi toàn bộ refresh token của User và xoá cache `session_version` của User trong Redis.

## 6. Audit log

- Mọi thao tác **ghi** trên back-office lưu: người làm, thời điểm, đối tượng, giá trị trước và sau ([business/02 §4](../business/02-actors-permissions.md)).
- Mọi lượt Staff **xem** dữ liệu cá nhân Người mua (chi tiết Khách hàng, chi tiết Đơn, tìm đơn theo SĐT) được ghi; mở danh sách đơn thì không (CMP-07).
- Audit ghi trong cùng transaction với thay đổi nghiệp vụ; bảng chỉ thêm, không sửa/xoá qua ứng dụng.
- Đã có (Ticket 89): mọi route ghi back-office của `identity`, Catalog, Giá khuyến mãi, Voucher, Cấu hình vận hành và ánh xạ phường/xã sang GHN (Ticket 129) ghi một dòng qua Port `AuditLog`; yêu cầu bị từ chối không ghi. Tồn kho dùng sổ biến động `inventory_movements` thay cho `audit_logs`. Chỉ Admin đọc `GET /admin/audit-logs` (`ADMINISTRATION_AUDIT_LOG_VIEW`); đọc không ghi audit. Lượt xem dữ liệu cá nhân (CMP-07) ghi `data_access_logs` qua Port `DataAccessLog` (Ticket 116): chi tiết Khách hàng, chi tiết Đơn, tìm theo SĐT (chỉ lưu HMAC, khoá `PII_HMAC_SECRET`); ghi đồng bộ trước khi trả. Chỉ Admin đọc `GET /admin/data-access-logs` (`ADMINISTRATION_DATA_ACCESS_LOG_VIEW`).

## 7. Rate limiting, webhook, secret, dữ liệu cá nhân

**Rate limiting** (Redis, mọi instance chung bộ đếm; Redis lỗi: route có giới hạn riêng — mọi route Auth — fail closed `503`, route chỉ dùng mức chung fail open — [ADR 0008](../adr/0008-redis-outage-degrades-not-unready.md), Ticket 107). Sau load balancer, IP lấy theo `TRUST_PROXY`. Health không đi qua rate limit. Hiện trạng giới hạn từng route: [03-api.md §1](./03-api.md#1-request-pipeline).

| Endpoint                                 | Khoá giới hạn |
| ---------------------------------------- | ------------- |
| Đăng nhập                                | IP + email    |
| Đăng ký, quên mật khẩu, gửi lại xác thực | IP + email    |
| Tính thử, đặt đơn                        | IP + giỏ      |

Webhook (VNPay, MoMo, GHN) **không** bị rate limit chung và không cần Redis.

**Webhook:** xác minh chữ ký/HMAC của từng Cổng trước khi đọc nội dung; sai chữ ký → từ chối và ghi cảnh báo. GHN không ký callback: `POST /webhooks/ghn` so sánh constant-time header `x-ghn-webhook-secret` với `GHN_WEBHOOK_SECRET`, sai hoặc thiếu → 401 (Ticket 128). Không bao giờ tin Return URL (BR-PAY-02). Chi tiết: [04-data-flows.md](04-data-flows.md#14-nguyên-tắc-tích-hợp-bên-ngoài).

**Secret:** chỉ đọc qua biến môi trường được validate lúc khởi động; production lấy từ secret manager; không commit `.env`. Khoá webhook, khoá JWT, khoá HMAC log tách riêng và xoay vòng được.

**Dữ liệu cá nhân** ([business/06](../business/06-compliance.md)): không lưu thông tin thẻ/ví; lưu bằng chứng đồng ý (CMP-02); Yêu cầu xoá dữ liệu **ẩn danh** tên, SĐT, email, địa chỉ nhưng giữ dữ liệu kế toán (CMP-05), chạy như job nhiều bước có trạng thái `processing → completed`. Với Đơn hàng lịch sử chưa gắn Tài khoản, Staff xác minh phạm vi từng hồ sơ theo CMP-05.9.

## 8. Logging và dữ liệu cá nhân

- Log có cấu trúc (JSON), kèm `requestId`. Chi tiết logger: [08-operations.md](08-operations.md).
- **Che PII** trước khi ghi: email, số điện thoại, tên, địa chỉ, token, mật khẩu, header `Authorization`/`Cookie` và payload webhook thanh toán bị mask hoặc loại bỏ bằng một danh sách field tập trung.
- **IP chỉ ghi dạng HMAC** (khoá bí mật riêng) — vẫn so khớp được để điều tra gian lận/rate limit, nhưng không đọc ngược ra IP.
- Log ứng dụng **tự xoá sau 30 ngày** ([business/06 §5](../business/06-compliance.md)). Audit log và bằng chứng đồng ý không phải log ứng dụng và theo thời hạn lưu riêng.
- Mức log theo lỗi (5xx, 4xx): [error-logging-conventions.md §3](../conventions/error-logging-conventions.md#3-log-level--khi-nào-log-gì).

## 9. Code còn khác mục tiêu

Các mục 1–8 là thiết kế mục tiêu. Cơ chế dùng chung chưa có hoặc khác trong code:

- Cache `session_version`, IP HMAC và che PII tập trung chưa có. Rate limit đã dùng Redis chung (Ticket 107), nhưng đăng nhập vẫn khoá theo IP, chưa theo IP + email ([03-api.md §1](./03-api.md#1-request-pipeline)).
- Kiểm chữ ký VNPay/MoMo có code trong `src/modules/payment/data/gateways/` nhưng chưa route IPN/webhook nào gọi tới.
- `OwnedResource`/`OwnershipGuard` có code và unit spec nhưng chưa route nào gắn.
- Chỉ Tài khoản `ACTIVE` được đăng nhập, refresh (refresh khoá dòng `users` rồi đọc lại trạng thái và `session_version`) và dùng access token (`JwtStrategy`); `PENDING` là Chờ kích hoạt, chưa có mật khẩu. Đăng ký, gửi lại Link kích hoạt và quên mật khẩu phát link `auth_email_tokens` dùng ở `POST /auth/set-password` (Ticket 96, 103); mã 6 chữ số đã gỡ. Chống dò email ở các route này chỉ dựa trên phản hồi giống nhau và `EmailThrottlerGuard` (Redis). Kiểm `session_version` đọc thẳng PostgreSQL, chưa có cache Redis.
- Luồng xác thực còn chạy theo cách trước [ADR 0022](../adr/0022-two-fixed-roles-and-link-based-activation.md) (chuyển dữ liệu cũ, Google chưa thu đồng ý...): danh sách duy nhất ở [modules/auth.md §10](./modules/auth.md#10-hiện-trạng-triển-khai-as-built).
- Giỏ và checkout chỉ cho Khách hàng đã đăng nhập ([Ticket 105](../../supporting/plan/tasks/done/105-remove-guest-checkout.md) gỡ giỏ vãng lai, Gộp giỏ và checkout chưa đăng nhập). Việc gỡ không gán Tài khoản cho Đơn hàng lịch sử chưa gắn.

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
        be["Backend API<br/>NestJS · :8080<br/>module auth, user-profile"]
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
    dev -->|"npm run db:seed (tạo Admin)"| db
```

### 10.2. Luồng

Sơ đồ luồng ở tài liệu nghiệp vụ, không vẽ lại ở đây:

- Đăng ký và kích hoạt: [business/07 §3.1](../business/07-identity-access.md#31-đăng-ký-và-kích-hoạt-tài-khoản-khách-hàng-us-501); Lời mời Quản lý shop: [§3.3](../business/07-identity-access.md#33-mời-và-kích-hoạt-quản-lý-shop-us-1001-us-1201).
- Đăng nhập, quên mật khẩu, đổi mật khẩu và đăng xuất: [business/07 §3.4–3.6](../business/07-identity-access.md#34-đăng-nhập-email-và-mật-khẩu-us-502-us-1202); token và phiên: mục 2, 5.
- Khoá Tài khoản Khách hàng (US-1302): [business/08 §4.1](../business/08-customer-account.md#41-khoá-và-mở-khoá-tài-khoản-khách-hàng-us-1302); route: [modules/user-profile.md §4.6](./modules/user-profile.md#46-back-office-quản-lý-shop-và-admin-khách-hàng-4).
