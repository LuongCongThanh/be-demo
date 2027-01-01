# 03. API

> Trạng thái: **Nháp** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Quy trình viết một API theo [`../convention/api-rules.md`](../conventions/api-rules.md) (code mẫu CRUD, tài liệu bổ trợ: [`api-crud-walkthrough.md`](../../supporting/guides/api-crud-walkthrough.md)). §1, §4, §5 mô tả code hiện tại; chỗ thiết kế mục tiêu còn khác được ghi riêng trong từng mục.

## 1. Request pipeline

Nguồn: `src/bootstrap/configure-app.ts`, `src/main.ts`, `src/app.module.ts`.

```mermaid
flowchart TD
    Req(["Request"]) --> MW["Middleware<br/>cookie-parser · CLS (nestjs-cls) · RequestIdMiddleware"]
    MW --> TH["RateLimitGuard toàn cục (token ThrottlerGuard)<br/>bộ đếm Redis, 20 request/phút"]
    TH --> G["Guard của controller, rồi của route<br/>@Authorize · @AuthorizeAccountType · EmailThrottlerGuard"]
    G --> MI["MetricsInterceptor"]
    MI --> VP["ValidationPipe<br/>whitelist + forbidNonWhitelisted + transform"]
    VP --> C["Controller"] --> S["Service"] --> DB[("PostgreSQL")]
    TH -. 429 .-> F["AllExceptionsFilter"]
    G -. 401 / 403 / 429 .-> F
    VP -. 400 .-> F
    S -. lỗi .-> F
    F --> Res(["Response"])
    C --> Res
```

**Khởi tạo app** (`configureApp`, dùng chung cho `main.ts` và e2e):

- `app.useLogger(new AppLogger())`: logger gắn `[requestId]` vào mỗi dòng ([08-operations.md §1](08-operations.md#1-log)).
- `enableVersioning({ type: VersioningType.URI, defaultVersion: '1' })` và `setGlobalPrefix('api', { exclude: ['metrics'] })`: route nghiệp vụ nằm ở `/api/v1/...`; `/metrics` không có prefix và không version (`VERSION_NEUTRAL`).
- `ValidationPipe` toàn cục với `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`: field không khai trong DTO → 400; body và query được chuyển sang class DTO và ép kiểu.
- `cookie-parser`: để `/auth/refresh` và `/auth/logout` đọc cookie refresh token.
- `main.ts` bật CORS (`credentials: true`, origin `FRONTEND_URL`; không giới hạn header, nên header client gửi như `X-Client-Surface` đi qua preflight) chỉ khi có `FRONTEND_URL`, và nghe ở `PORT` (mặc định 8080). Biến môi trường: [12-configuration.md](./12-configuration.md).

**Middleware** (`app.module.ts`): `ClsModule` mở ngữ cảnh CLS cho mỗi request (cần cho `TransactionHost`). `RequestIdMiddleware` áp cho mọi route: giữ `X-Request-Id` của upstream nếu khớp `^[A-Za-z0-9_.-]{1,128}$`, không thì sinh `randomUUID()`; luôn trả header `X-Request-Id` và lưu id vào `AsyncLocalStorage` (`RequestContext`).

**Rate limit:**

- `ThrottlerModule.forRootAsync`, mức chung `{ name: 'default', ttl: 60_000, limit: 20 }`, storage là `RateLimitStore` (`src/infrastructure/rate-limit/`, Redis qua `REDIS_URL`): mọi instance chia chung bộ đếm (Ticket 107). `RateLimitGuard` (kế thừa `ThrottlerGuard`, đăng ký dưới token `ThrottlerGuard`) là `APP_GUARD`: mọi route trừ health (`@SkipThrottle`), 20 request/phút. Khoá đếm gồm tên class, tên handler và IP (băm sha256), nên mỗi route có bộ đếm riêng cho mỗi IP. IP lấy theo `TRUST_PROXY` (Express `trust proxy`, số hop; mặc định 0 = không tin `X-Forwarded-For`, sau reverse proxy IP là địa chỉ của proxy).
- Ghi đè trong `auth.controller.ts`:

| Route                                                        | Giới hạn                                                                                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/login`, `POST /auth/google`                      | `@Throttle` 5 request/phút                                                                                                                                  |
| `POST /auth/set-password`                                    | `@Throttle` 5 request/phút (`password.controller.ts`)                                                                                                       |
| `POST /auth/register`, `POST /auth/refresh`                  | `@Throttle` 20 request/phút (bằng mức chung); `register` cộng `EmailThrottlerGuard` như dòng dưới                                                           |
| `POST /auth/resend-activation`, `POST /auth/forgot-password` | Mức chung, cộng `EmailThrottlerGuard`: 1 request/phút cho mỗi cặp route + email (sha256), đếm trên Redis; thiếu email thì không đếm, ValidationPipe trả 400 |

- Ngoài Auth: `GET /provinces` và `GET /provinces/:code/wards` có `@Throttle` 120 request/phút (`province.controller.ts`), để một người đổi địa chỉ nhiều lần không chạm 429.
- Vượt giới hạn → 429. Redis lỗi (ADR 0008): route có `@Throttle` riêng hoặc `EmailThrottlerGuard` (mọi route Auth ở bảng trên, `PUT /me/password` và hai route `/provinces`) fail closed `503` `Rate limit store unavailable`; route chỉ dùng mức chung cho qua (fail open) và log warn tối đa mỗi phút một lần. Route fail closed khai `503` trong Swagger bằng `@ApiRateLimitStoreUnavailable()` (`src/infrastructure/rate-limit/`). `ThrottlerGuard` trả message `ThrottlerException: Too Many Requests`; `EmailThrottlerGuard` trả `Too many requests`. Swagger khai 429 cho mọi operation (`addTooManyRequestsResponse` trong `src/bootstrap/openapi.ts`).

**Guard.** Nest chạy guard toàn cục, rồi guard gắn ở controller, rồi guard gắn ở method. Không có guard xác thực toàn cục: route không gắn guard là route công khai.

| Decorator / guard                                                                        | Guard chạy                          | Lỗi                                                                                                                       |
| ---------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `@Authorize(...Permission)` (back-office, `GET`/`PATCH /me`, `PUT /me/password`, logout) | `JwtAuthGuard` → `PermissionsGuard` | Token thiếu/sai/hết hạn → 401; thiếu một Quyền đã khai → 403 `Forbidden resource`. Không truyền Quyền = chỉ cần đăng nhập |
| `@AuthorizeAccountType('CUSTOMER')` (`/me/addresses*`, `/me/consents/*`, `/cart/me*`)    | `JwtAuthGuard` → `AccountTypeGuard` | 401; sai loại tài khoản → 403 `Forbidden resource`                                                                        |
| `EmailThrottlerGuard`                                                                    | Xem bảng rate limit                 | 429                                                                                                                       |

Quyền tính từ loại Tài khoản (`accountType`, claim `role` của access token) qua hằng số `permissionsOf` (`src/security/contracts/role-permissions.ts`), không đọc DB mỗi request và không đọc Quyền trong token. `OwnershipGuard` và `@OwnedResource` có code (`src/security/authorization/ownership/`) nhưng chưa route nào gắn.

**Khác thiết kế mục tiêu:**

- Đăng nhập chưa có khoá giới hạn IP + email, chỉ theo IP ([05-auth-security.md](./05-auth-security.md)).
- Giỏ (`/cart/me*`) và checkout (`CheckoutController`) chỉ cho Khách hàng Hoạt động đã đăng nhập: `@AuthorizeAccountType('CUSTOMER')`, không token → 401, sai loại Tài khoản → 403 (ADR 0027).
- Chưa có route IPN VNPay/MoMo. Khi có, chúng xác thực bằng chữ ký riêng ([04-data-flows.md](04-data-flows.md#14-nguyên-tắc-tích-hợp-bên-ngoài)). Webhook GHN `POST /webhooks/ghn` đã có (Ticket 128): GHN không ký callback, nên `GhnWebhookSecretGuard` so sánh header `x-ghn-webhook-secret` với `GHN_WEBHOOK_SECRET` (constant-time), sai → 401; route không chịu giới hạn request chung (`@SkipThrottle`). Chi tiết: [modules/fulfillment.md §4](./modules/fulfillment.md#4-api).
- Chi tiết xác thực và phiên: [05-auth-security.md](./05-auth-security.md).

## 2. Versioning

Mọi route dưới `/api/v1`, Swagger ở `/docs` (ADR 0002).

## 3. Nhóm route

Bảng dưới là phân nhóm mục tiêu. Route đang có: [`../../openapi/openapi.json`](../../openapi/openapi.json).

| Nhóm                 | Prefix              | Người gọi                          | Ví dụ                                                                                                                                                           |
| -------------------- | ------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storefront public    | `/api/v1/`          | Mọi người                          | `GET /products`, `GET /products/slug/:slug`, `GET /categories`, `POST /checkout/quote`                                                                          |
| Storefront Người mua | `/api/v1/`          | `customer`                         | `/cart/me`, `POST /checkout/orders/COD`, `POST /orders/{code}/payments`, `POST /orders/{code}/cancel`, `GET /me/orders`                                         |
| Xác thực             | `/api/v1/auth/`     | Mọi loại Tài khoản, chưa đăng nhập | `POST /auth/login` (header `X-Client-Surface`), `/auth/set-password`, `/auth/refresh`; chi tiết [modules/auth.md §4](./modules/auth.md#4-api-thiết-kế-mục-tiêu) |
| Tài khoản            | `/api/v1/me`        | Mọi loại Tài khoản đã đăng nhập    | hồ sơ, đổi mật khẩu; chỉ `customer`: sổ địa chỉ, lịch sử đơn, ngôn ngữ, lựa chọn email marketing (`/me/consents/marketing-email`)                               |
| Back-office          | `/api/v1/admin/`    | `staff`, `admin`                   | đơn, tồn kho, Kiểm kê, Sản phẩm, Voucher, Đổi trả, Hoàn tiền                                                                                                    |
| Chỉ Admin            | `/api/v1/admin/`    | `admin`                            | Tài khoản Quản lý shop (`/admin/staff`), cấu hình, báo cáo                                                                                                      |
| Callback             | `/api/v1/webhooks/` | VNPay, MoMo, GHN                   | `/webhooks/vnpay`, `/webhooks/momo`, `/webhooks/ghn`                                                                                                            |

Ma trận quyền đầy đủ: [02-actors-permissions.md](../business/02-actors-permissions.md) §3. Đơn được tham chiếu bằng Mã đơn (BR-ORD-03) ở storefront, không lộ `id` nội bộ.

## 4. Định dạng lỗi

Mọi lỗi đi qua một `AllExceptionsFilter` (`src/http/filters/all-exceptions.filter.ts`, `APP_FILTER`). Response có ba field cố định và `code` tuỳ chọn (`ErrorResponseDto`, `src/common/swagger/error-response.dto.ts`):

```json
{
  "statusCode": 409,
  "message": "Price, stock, voucher, or shipping changed; request a new quote",
  "requestId": "7c9e6679-7425-40de-944b-e07fc1f90ae7"
}
```

| Field        | Kiểu                   | Ý nghĩa                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `statusCode` | number                 | Trùng HTTP status.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `message`    | `string` \| `string[]` | Mảng khi `ValidationPipe` từ chối DTO (mỗi phần tử một lỗi field); chuỗi trong mọi trường hợp khác. Message lỗi nghiệp vụ viết bằng tiếng Anh; message ánh xạ lỗi Prisma viết bằng tiếng Việt.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `requestId`  | string                 | Trùng header `X-Request-Id`. Vắng mặt nếu lỗi xảy ra ngoài ngữ cảnh request (JSON bỏ field `undefined`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `code`       | string, tuỳ chọn       | Mã ổn định để client rẽ nhánh giao diện ([ADR 0025](../adr/0025-optional-error-code-for-client-branching.md)). Hiện có `invalid_link` (`POST /auth/set-password`), `consent_required` (`POST /auth/register`, `POST /auth/set-password`, `POST /auth/google`), `current_password_incorrect` và `password_not_set` (`PUT /me/password`), `invalid_transition` (`POST /orders/:code/cancel` và `POST /admin/orders/:id/confirm`, `/start-packing`, `/cancel` khi trạng thái đơn không cho chuyển; trong kết quả từng đơn của route hàng loạt), `invalid_province` và `invalid_ward` (`POST /checkout/quote`, `POST` và `PATCH /me/addresses`), `invalid_ghn_ward` (`PUT /admin/ghn-ward-mappings/:wardCode` khi GHN không có phường đó trong tỉnh), `shipment_in_progress` (`POST /admin/orders/:id/hand-over` và `PATCH /admin/orders/:id/contact` khi Vận đơn đang tạo hoặc đã tạo), `shipment_creation_pending` (`POST /admin/orders/:id/cancel` khi Vận đơn đang `creating`/`creation_unknown`), `contact_not_editable` (`PATCH /admin/orders/:id/contact` khi đơn đã qua `PACKING` hoặc chưa `PLACED`), `flag_already_resolved` (`POST /admin/orders/:id/flags/:flagId/resolve`), `return_not_allowed`, `return_quantity_exceeded`, `return_reason_not_allowed` (`POST /admin/orders/:id/returns`; mã cuối cả ở `PATCH /admin/returns/:id/reason`), `refund_exceeds_received` (`POST /admin/returns/:id/decide`), `refund_already_recorded` (`POST /admin/refunds/:id/record`), `restock_not_awaited` và `shipment_exception_open` (`POST /admin/orders/:id/restock`; mã sau khi đơn T14 còn Cờ sự cố mở). `POST /admin/orders/:id/hand-over` cũng trả `invalid_transition` khi đơn không ở `PACKING`; các route `/admin/returns/:id/*` trả mã này khi sai bước. Không có thì bỏ hẳn field. |

**Filter chọn status theo thứ tự:**

1. Lỗi nghiệp vụ (`BusinessError`, `src/common/errors/business-errors.ts`) → status theo class, `message` và `code` (nếu có) của lỗi. Lớp con `BusinessError` chưa có trong bảng ánh xạ → 500 `Internal server error`. Bảng class: [error-logging-conventions.md §2.1](../conventions/error-logging-conventions.md#21-bảng-lỗi).
2. `HttpException` của Nest (guard, pipe, `ServiceUnavailableException` của Cloudinary, route không tồn tại…) → status của exception; `message` lấy từ body của exception.
3. `Prisma.PrismaClientKnownRequestError` → status và `message` theo bảng ánh xạ ở [error-logging-conventions.md §2](../conventions/error-logging-conventions.md#2-response-shape-lỗi--thống-nhất-toàn-app); mã không có trong bảng → 500.
4. Mọi lỗi khác → 500 `Internal server error`.

Mức log theo lỗi: [error-logging-conventions.md §3](../conventions/error-logging-conventions.md#3-log-level--khi-nào-log-gì).

**Khoảng trống so với thiết kế mục tiêu:** chỉ `invalid_link` (Ticket 96), `consent_required` (Ticket 103), `current_password_incorrect` và `password_not_set` (Ticket 100), `invalid_transition` (Ticket 30), `invalid_province` và `invalid_ward` (Ticket 127), `shipment_in_progress` và `shipment_creation_pending` (Ticket 32), `invalid_ghn_ward` (Ticket 129), `contact_not_editable` và `flag_already_resolved` (Ticket 33) có `code`; response không có `details`. Các mã mục tiêu như `OUT_OF_STOCK` (BR-INV-06, kèm Biến thể thiếu và số còn), `QUOTE_CHANGED`/`QUOTE_EXPIRED` (ADR 0013), `COD_LIMIT_EXCEEDED` (BR-PAY-06), `ORDER_NOT_FOUND` (US-401 AC2) chưa tồn tại; hiện các tình huống này là `ConflictError`/`NotFoundError` với message tiếng Anh. Thêm `code` là thay đổi API Contract, cần Ticket riêng. _(Đã thay bởi [ADR 0025](../adr/0025-optional-error-code-for-client-branching.md): `code` là trường tuỳ chọn, được thêm ở Ticket 96 cho `invalid_link`/`consent_required`; các mã mục tiêu khác thêm theo Ticket của nghiệp vụ tương ứng. Lỗi chống dò tài khoản không có `code`.)_

## 5. Phân trang, lọc, sắp xếp

- Danh sách dùng offset: query `page` (mặc định 1, tối thiểu 1) và `limit` (mặc định 20, 1–100), khai trong `PaginationDto` (`src/common/pagination/pagination.dto.ts`); sai → 400.
- Response từ `paginate()` (`src/common/pagination/paginate.ts`):

```json
{ "data": [], "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
```

- `paginate()` chạy `findMany({ skip: (page - 1) * limit, take: limit })` song song với `count()`; `totalPages = ceil(total / limit)`, bằng 0 khi không có dòng nào. Thứ tự mặc định `NEWEST_FIRST`: `createdAt desc`, rồi `id desc`.
- Route đang dùng: `GET /products` (storefront), danh sách Sản phẩm, Danh mục, Voucher, vai trò và Staff ở back-office.
- Lọc và sắp xếp Sản phẩm theo US-102, BR-CAT-12, BR-CAT-13; tham số lọc dùng mã size và mã màu (BR-CAT-11).
- **Mục tiêu chưa có:** phân trang cursor (`cursor`, `limit` theo `(created_at, id)`) cho danh sách back-office lớn (đơn, biến động tồn kho, audit).

## 6. Idempotency

| Thao tác                                | Cơ chế                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Đặt đơn COD `POST /checkout/orders/COD` | Đã có. Header `Idempotency-Key` bắt buộc (thiếu hoặc dài quá 255 ký tự → `400`); lưu bảng `idempotency_keys` theo scope `checkout.place-order` + key, cùng hash của body và người gọi, và response (`PlaceCodOrderService`). Gửi lại cùng key, cùng body → trả response đã lưu; cùng key khác body → `409`; key đang xử lý → `409`      |
| Tạo link thanh toán                     | Mục tiêu: `Idempotency-Key` như trên; mã giao dịch gửi Cổng sinh một lần và dùng lại khi retry (ADR 0004)                                                                                                                                                                                                                               |
| IPN VNPay/MoMo                          | Mục tiêu: khử trùng theo mã giao dịch Cổng (BR-PAY-03)                                                                                                                                                                                                                                                                                  |
| Webhook GHN                             | Đã có (Ticket 128). Khử trùng theo mã Vận đơn + trạng thái + thời điểm: UK `shipment_events(shipment_id, dedup_key)`, `dedup_key` = `<ghn_status>@<thời điểm GHN ISO>`; Đối soát dùng cùng khoá. Gửi lại trả `200 { received: true }`, không lưu lần hai ([04-data-flows.md](04-data-flows.md#93-thông-báo-tới-không-theo-thứ-tự) §9.3) |
| Yêu cầu Hoàn tiền                       | Đã có (Ticket 34): một yêu cầu mỗi thao tác nghiệp vụ mỗi Thanh toán (BR-REF-06): khoá dòng nguồn tiền và UK partial trên `refunds`                                                                                                                                                                                                     |

Bản ghi idempotency đang `processing` quá ngưỡng thời gian thì retry phải đối soát với Cổng trước, không tạo lời gọi mới mù quáng.
