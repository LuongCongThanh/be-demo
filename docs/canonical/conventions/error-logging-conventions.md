# Convention: Error Handling & Logging (ecommerce project)

> 📖 Xem [README.md](README.md) để biết vị trí file này trong toàn bộ convention và thứ tự đọc.

Tài liệu này dành cho **dev trong team tự đọc và tự viết code**. Đọc xong, bạn biết: lỗi ở mọi tầng (domain, Prisma, không lường trước) đi đâu về đâu, response lỗi client nhận có shape gì, và log ra sao để trace được 1 request cụ thể qua nhiều dòng log.

## 1. Kiến trúc tổng quan

```
Lỗi nghiệp vụ đã biết trước → domain/application ném lỗi từ bộ lỗi chung `src/common/errors/`;
                              AllExceptionsFilter đổi sang HTTP (tầng HTTP vẫn được ném HTTP exception)
Prisma error được hỗ trợ    → AllExceptionsFilter tự map sang HTTP status tương ứng
Lỗi không lường trước       → AllExceptionsFilter bắt, trả 500 generic, log stack
```

`AllExceptionsFilter` (`../../src/http/filters/all-exceptions.filter.ts`, đăng ký global qua `APP_FILTER` trong `app.module.ts`) là **safety net cho lỗi không lường trước, không phải nơi định nghĩa domain error** — nguyên tắc này giữ nguyên như đã ghi ở `api-rules.md` §R2/§R6, tài liệu này chỉ mô tả phần filter đã được implement thật (trước đây là gap chưa code).

## 2. Response shape lỗi — thống nhất toàn app

```json
{ "statusCode": 404, "message": "Resource #123 not found", "requestId": "6bc8950d-..." }
```

- `message` có thể là `string` (lỗi đơn) hoặc `string[]` (nhiều lỗi validate cùng lúc từ `class-validator`) — giữ nguyên hành vi mặc định của `ValidationPipe`, không ép về 1 string.
- `requestId` luôn có mặt (trừ khi middleware chưa chạy tới, cực hiếm) — dùng để đối chiếu với dòng log server khi debug/support (xem [§4](#4-request-id--trace-1-request-qua-nhiều-dòng-log)).
- `code` tuỳ chọn ([ADR 0025](../adr/0025-optional-error-code-for-client-branching.md)): chỉ lỗi nghiệp vụ client phải rẽ nhánh mới có, ném bằng `new InvalidInputError(message, { code: 'invalid_link' })`. Danh sách mã ở `ERROR_CODES` (`src/common/errors/business-errors.ts`); thêm mã là thay đổi API Contract. Lỗi chống dò tài khoản (BR-AUTH-01, BR-AUTH-08) không bao giờ có `code`. Không có field `details`. Thứ tự filter chọn status: [03-api.md §4](../architecture/03-api.md#4-định-dạng-lỗi).
- Prisma error được map (implementation: `src/http/filters/all-exceptions.filter.ts`):

| Mã Prisma | HTTP | `message`                                                                           |
| --------- | ---- | ----------------------------------------------------------------------------------- |
| `P2002`   | 409  | `Giá trị đã tồn tại cho field: <cột>` (không đọc được cột thì `Giá trị đã tồn tại`) |
| `P2003`   | 409  | `Bản ghi đang được tham chiếu bởi dữ liệu khác, không thể thực hiện thao tác`       |
| `P2011`   | 400  | `Thiếu giá trị bắt buộc cho một trường dữ liệu`                                     |
| `P2014`   | 409  | `Thao tác vi phạm quan hệ bắt buộc giữa các bản ghi`                                |
| `P2025`   | 404  | `Record không tồn tại`                                                              |
| mã khác   | 500  | `Internal server error`                                                             |

### 2.1. Bảng lỗi

Lỗi nghiệp vụ (`src/common/errors/business-errors.ts`), đổi sang HTTP ở `BUSINESS_ERROR_STATUS` của `AllExceptionsFilter`. Lớp con của một class dưới đây nhận status của class cha. Lớp con trực tiếp của `BusinessError` không có trong bảng → `500 Internal server error`.

| Class                  | HTTP | Dùng khi                                                                                        | Ví dụ trong code                                                                                                                                  |
| ---------------------- | ---- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `InvalidInputError`    | 400  | Input đúng kiểu DTO nhưng sai luật nghiệp vụ                                                    | Danh mục làm cha của chính nó (`admin-category.service.ts`); thiếu `Idempotency-Key` (`checkout-input.ts`); Tính thử thiếu hàng                   |
| `UnauthenticatedError` | 401  | Không xác định được người gọi                                                                   | Sai email/mật khẩu (`session.service.ts`); Google ID token sai hoặc chưa cấu hình `GOOGLE_CLIENT_ID` (`google-login.service.ts`)                  |
| `ForbiddenError`       | 403  | Biết người gọi nhưng tài nguyên không thuộc về họ                                               | Tính thử của người mua khác (`place-cod-order.service.ts`)                                                                                        |
| `NotFoundError`        | 404  | Tài nguyên không có hoặc không được thấy                                                        | Giỏ, Biến thể, địa chỉ, Tính thử không tồn tại                                                                                                    |
| `ConflictError`        | 409  | Trạng thái hiện tại không cho phép thao tác: trùng, hết hàng, dữ liệu đã đổi, request song song | Hết hàng khi thêm vào giỏ (`cart.service.ts`); Tính thử hết hạn hoặc lệch fingerprint, vượt hạn mức COD, `Idempotency-Key` dùng lại với body khác |
| `UnprocessableError`   | 422  | Request đúng dạng nhưng tài nguyên ngoài chưa sẵn sàng                                          | Gắn ảnh khi file chưa upload hoặc sai định dạng/kích thước (`admin-product-image.service.ts`, `admin-category-image.service.ts`)                  |
| `UnavailableError`     | 503  | Dịch vụ ngoài lỗi hoặc thiếu cấu hình                                                           | Cổng VNPay/MoMo lỗi hoặc thiếu biến `VNPAY_*`/`MOMO_*` (`modules/payment/infrastructure/`)                                                        |

Lỗi HTTP ném ở tầng HTTP (không phải `BusinessError`) giữ status của Nest:

| Nguồn                                                            | HTTP | `message`                                                          |
| ---------------------------------------------------------------- | ---- | ------------------------------------------------------------------ |
| `ValidationPipe` (DTO sai, field lạ)                             | 400  | Mảng lỗi field                                                     |
| `JwtAuthGuard`, `OptionalCustomerAuthGuard`                      | 401  | `Unauthorized`                                                     |
| `PermissionsGuard`, `AccountTypeGuard` trả `false`               | 403  | `Forbidden resource`                                               |
| `ThrottlerGuard`                                                 | 429  | `ThrottlerException: Too Many Requests`                            |
| `EmailThrottlerGuard`                                            | 429  | `Too many requests`                                                |
| `CloudinaryClient` (`ServiceUnavailableException`)               | 503  | `Image storage is not configured` / `Image storage is unavailable` |
| `cart.controller.ts` thiếu `X-Cart-Session` ở `POST /cart/merge` | 400  | `X-Cart-Session is required`                                       |

## 3. Log level — khi nào log gì

- **`5xx` (không lường trước)**: `AllExceptionsFilter` tự động `.error()` kèm stack trace. Không cần tự log lại ở service.
- **`4xx` (lỗi nghiệp vụ dự kiến — 400/401/403/404/409...)**: **không log** ở tầng filter — đây là luồng bình thường (user nhập sai, chưa đăng nhập, trùng dữ liệu...), log ra sẽ tạo noise, khó tìm lỗi thật giữa hàng nghìn dòng "login failed vì sai password".
- **Business event quan trọng** (đăng ký thành công, huỷ đơn, thanh toán...) — tự log ở service bằng `Logger` (`new Logger(ClassName.name)`, pattern đã có ở `RegistrationService`/`PasswordResetService`/`MailService`) ở mức `.log()`; audit trail chi tiết hơn (ai làm gì, lúc nào) nằm ngoài phạm vi convention này — xem `api-rules.md` §A (§16) khi cần.
- **Không log secret**: password, token thô (JWT, refresh token, token trong link đặt mật khẩu), `Authorization` header — không bao giờ đưa vào message log, kể cả lúc debug tạm thời.

## 4. Request-id — trace 1 request qua nhiều dòng log

Mỗi request HTTP được gắn 1 `requestId` (UUID) ngay từ `RequestIdMiddleware` (`../../src/http/middleware/request-id.middleware.ts`, áp dụng cho `'*'` trong `AppModule.configure()`):

- Nếu request có header `X-Request-Id` an toàn (1–128 ký tự, chỉ gồm chữ/số, `_`, `.` hoặc `-`) → giữ nguyên để trace xuyên service.
- Nếu header thiếu hoặc không an toàn → tự sinh bằng `randomUUID()`; không echo nguyên giá trị do client cung cấp.
- Luôn trả lại trong response header `X-Request-Id` — client/QA có thể lấy giá trị này để báo lỗi kèm log.
- Lưu vào `AsyncLocalStorage` qua `RequestContext` (`../../src/infrastructure/observability/logging/request-context.ts`) — không cần truyền tay qua tham số hàm.

**Không cần sửa gì ở code cũ để có request-id trong log.** `AppLogger` (`../../src/infrastructure/observability/logging/app-logger.ts`, đăng ký qua `app.useLogger(new AppLogger())` trong `configureApp()`) tự động gắn `[requestId]` vào đầu message của **mọi** `Logger` instance sẵn có trong codebase — vì NestJS route mọi `new Logger(context)` qua logger đã đăng ký toàn cục. Ví dụ log thật:

```
[Nest] 46792 - ... [MailService] [922cba7c-8aa7-4c51-9c5b-7316afbb6ace] [DEV] Would send verification email to ...
```

> Viết code service mới **không cần** tự thêm request-id vào message — cứ `this.logger.log('...')` như bình thường, `AppLogger` tự lo phần còn lại.

## 5. Khi nào tự ném lỗi ở service (không dựa vào filter)

Nếu lỗi nghiệp vụ đã biết trước (trùng field unique, còn record con tham chiếu, sai business rule...), ném rõ ràng ở service kèm message cụ thể bằng bộ lỗi chung `src/common/errors/`: `NotFoundError` (404), `ConflictError` (409), `InvalidInputError` (400), `UnprocessableError` (422), `UnauthenticatedError` (401), `ForbiddenError` (403), `UnavailableError` (503), hoặc lớp con của chúng. `domain/` và `application/` không import HTTP exception của `@nestjs/common`; `AllExceptionsFilter` đổi lỗi chung sang HTTP ở **một chỗ duy nhất** (cùng mã, `message` và shape response). Không để rơi xuống filter với message Prisma generic. Pre-check (unique, FK) vẫn không thay thế constraint ở DB — filter là lớp bảo vệ cuối cùng, không phải lớp duy nhất.

Tầng HTTP (controller, guard, strategy trong `admin/`, `storefront/`, `presentation/`) vẫn được ném HTTP exception của NestJS. Chi tiết: [module-architecture-conventions.md §5](module-architecture-conventions.md#5-xử-lý-lỗi).

## 6. Khi nào tự `try/catch` trong service

**Không** bọc `try/catch` chỉ để log rồi ném lại nguyên văn (`catch (e) { this.logger.error(e); throw e; }`) — `AllExceptionsFilter` đã tự log mọi lỗi `5xx` kèm stack, log thêm ở service chỉ tạo 2 dòng log trùng nhau cho cùng 1 lỗi.

**Có** dùng `try/catch` khi:

- **Dịch lỗi tầng dưới thành lỗi nghiệp vụ cụ thể** (vd. adapter bắt `Prisma.PrismaClientKnownRequestError` mã `P2002` để ném `ConflictError` với message rõ nghĩa nghiệp vụ — xem [§5](#5-khi-nào-tự-ném-lỗi-ở-service-không-dựa-vào-filter)).
- **Side-effect không quan trọng bằng luồng chính, cho phép fail mà không làm hỏng cả request** (best-effort — vd. gửi email xác thực thất bại không nên làm `register()` trả lỗi cho user). Trường hợp này **phải tự log lỗi rõ ràng** trước khi nuốt nó — nuốt lỗi mà không log nghĩa là không ai biết side-effect đó từng thất bại (filter không thấy lỗi vì bạn đã bắt nó).

## Checklist khi thêm endpoint mới

- [ ] Lỗi nghiệp vụ đã biết trước ném rõ ràng ở service từ bộ lỗi chung, không phó mặc cho `AllExceptionsFilter`
- [ ] Không log secret (password, token, header `Authorization`) trong bất kỳ message log nào
- [ ] Business event quan trọng (nếu có) log ở mức `.log()`, không cần tự thêm request-id
- [ ] Không tự bắt exception rồi nuốt lỗi im lặng — nếu nuốt (best-effort side-effect), phải tự log rõ ràng (xem [§6](#6-khi-nào-tự-trycatch-trong-service))
