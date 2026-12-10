# Báo cáo module Auth 2026-12-10

> Tài liệu bổ trợ: chỉ tham khảo, không phải luật. Đặc tả module ở `docs/canonical/modules/auth.md`, luật kiểm thử ở `docs/canonical/testing/`.

## Tóm tắt

- Module `src/modules/auth` có 10 endpoint, khớp `docs/openapi/openapi.json`. Bố cục thư mục đúng ADR 0024 và không phụ thuộc module nghiệp vụ khác.
- Đã xong: đăng ký kích hoạt bằng link kèm Consent (Ticket 103), quên/đặt lại mật khẩu, kiểm tra `X-Client-Surface`, refresh token xoay vòng có phát hiện dùng lại, bỏ khoá đăng nhập.
- Còn thiếu chính:
  - Google login chưa thu Consent, còn dùng số điện thoại giả `0000000000`, chưa kích hoạt được Customer `PENDING` (Ticket 98).
  - Chưa có `PUT /me/password`; `logout-all` chưa tăng `session_version` nên access token còn sống tới 15 phút (Ticket 100).
  - Chưa có mời Staff qua email (Ticket 97).
  - Chưa có hash email ẩn danh (BR-AUTH-09).
- Rủi ro vận hành lớn nhất: rate limit nằm trong bộ nhớ từng process, không chạy đúng khi có nhiều instance.
- Test: 111 unit test pass; 77 test e2e. Chỉ BR-AUTH-07, BR-AUTH-08 và US-1202 có nhãn trong tên test.

## Cấu trúc

| Thư mục                     | File | Dòng |
| --------------------------- | ---- | ---- |
| `api/controllers`           | 4    | 288  |
| `api/guards`                | 4    | 210  |
| `api/dto`                   | 10   | 161  |
| `services` (gốc)            | 6    | 313  |
| `services/login`            | 7    | 733  |
| `services/email-link`       | 4    | 407  |
| `services/signup`           | 2    | 228  |
| `services/password`         | 4    | 150  |
| `services/contracts` (Port) | 5    | 86   |
| `models`                    | 6    | 187  |
| `data/prisma`               | 3    | 202  |
| `data/google`               | 1    | 18   |
| `auth.module.ts`            | 1    | 85   |

Tổng khoảng 60 file, 3068 dòng.

- `auth.module.ts` gắn Port bằng `useExisting`: `AccountRepository`, `AuthTokenRepository`, `EmailTokenRepository`, `GoogleIdentityVerifier`. Module chỉ export `PassportModule` và `AuthService`.
- App không khởi động khi thiếu `JWT_ACCESS_SECRET`. Access token mặc định sống `15m` (`JWT_ACCESS_TTL`).
- Phụ thuộc: chỉ `src/infrastructure` (database, mail, audit), `common`, `security`. Consent đi qua Port `ConsentEvidence`, nối ở `src/composition/consent-evidence.module.ts` (ADR 0026).
- Không file nguồn nào vượt 200 dòng; lớn nhất là `auth.controller.ts` với 166 dòng. Hai spec vượt 200 dòng (`session.service.spec.ts` 337, `set-password.service.spec.ts` 216); luật 200 dòng miễn cho file test.
- Không có `TODO`/`FIXME` hay `any`.

## Endpoint

Throttle mặc định toàn app: 20 request/phút/IP (`ThrottlerGuard` là `APP_GUARD`).

| Route                          | Bảo vệ                          | Throttle                           |
| ------------------------------ | ------------------------------- | ---------------------------------- |
| `POST /auth/register`          | công khai                       | 20/phút IP + `EmailThrottlerGuard` |
| `POST /auth/resend-activation` | công khai                       | mặc định + `EmailThrottlerGuard`   |
| `POST /auth/login`             | bắt buộc `X-Client-Surface`     | 5/phút                             |
| `POST /auth/google`            | bắt buộc `X-Client-Surface`     | 5/phút                             |
| `POST /auth/refresh`           | cookie refresh, không JWT guard | 20/phút                            |
| `GET /auth/me`                 | `@Authorize`                    | mặc định                           |
| `POST /auth/logout`            | `@Authorize`                    | mặc định                           |
| `POST /auth/logout-all`        | `@Authorize`                    | mặc định                           |
| `POST /auth/forgot-password`   | công khai                       | mặc định + `EmailThrottlerGuard`   |
| `POST /auth/set-password`      | công khai                       | 5/phút                             |

- Cookie refresh: `httpOnly`, `secure`, `sameSite: strict`, `path: /api/v1/auth`, sống 7 ngày (`REFRESH_TOKEN_TTL`).
- Cả hai controller dùng tag OpenAPI `STOREFRONT_AUTH` dù phục vụ cả hai Surface.
- So với đích ở `auth.md` §4: còn thiếu `PUT /me/password`, và `GET /me` chưa thay `GET /auth/me` (Ticket 100).

## Luật nghiệp vụ

| Mã                                              | Trạng thái | Ghi chú                                                                                                                                                           |
| ----------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-AUTH-01 không lộ email tồn tại               | Xong       | register, resend, forgot trả cùng thông điệp; login sai trả 401 chung. Email chưa xác minh trả "Email is not verified", nhưng chỉ sau khi đúng mật khẩu.          |
| BR-AUTH-02 link kích hoạt 24h, dùng một lần     | Xong       | Link mới huỷ link cũ dưới khoá dòng `users`. Loại Invitation chưa có (Ticket 97).                                                                                 |
| BR-AUTH-03 chính sách mật khẩu                  | Một phần   | Tối thiểu 15 ký tự, đủ hoa, thường, số, ký tự đặc biệt. "Nhập hai lần" không có ở API, có lẽ thuộc client (chưa xác minh).                                        |
| BR-AUTH-04 link đặt lại 1h, dùng một lần        | Xong       |                                                                                                                                                                   |
| BR-AUTH-05 hết phiên sau 7 ngày không dùng      | Một phần   | Refresh sống 7 ngày từ lúc cấp, xoay vòng mỗi lần dùng nên tương đương 7 ngày idle; không có logic idle riêng.                                                    |
| BR-AUTH-06 thu hồi mọi phiên                    | Một phần   | Có khi đặt lại mật khẩu và khi khoá tài khoản. Thiếu: `logout-all` không tăng `session_version`, chưa có đổi mật khẩu, đổi email bởi Admin, ẩn danh hoá.          |
| BR-AUTH-07 không khoá tài khoản, chỉ rate limit | Xong       | Cột khoá đã xoá (migration `20261209090000`).                                                                                                                     |
| BR-AUTH-08 Surface khớp loại tài khoản          | Xong       | Thiếu hoặc sai header trả 400.                                                                                                                                    |
| BR-AUTH-09 hash email ẩn danh                   | Chưa có    | Phụ thuộc US-1101, ngoài module auth.                                                                                                                             |
| BR-AUTH-10 email theo ngôn ngữ khách            | Xong       | `locale` thuộc `vi`, `en`.                                                                                                                                        |
| BR-AUTH-11 Consent cho tài khoản cũ             | Một phần   | `set-password` đòi Consent khi chưa có bằng chứng (lỗi `consent_required` trước khi dùng link). Thiếu đường Google (Ticket 98) và chuyển dữ liệu cũ (Ticket 104). |

| User story                                   | Trạng thái                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| US-501 đăng ký, kích hoạt                    | Xong                                                                                             |
| US-502 đăng nhập Google                      | Một phần: thiếu Consent, số điện thoại giả, Customer `PENDING` bị trả 401 thay vì được kích hoạt |
| US-503 quên mật khẩu                         | Xong                                                                                             |
| US-507, US-1204 đổi mật khẩu                 | Chưa có (Ticket 100)                                                                             |
| US-508, US-1205 đăng xuất                    | Một phần: access token sống tới hết TTL                                                          |
| US-1001 mời Staff, US-1201 kích hoạt lời mời | Chưa có (Ticket 97); `AuthService.createStaffAccount` vẫn nhận mật khẩu ban đầu                  |
| US-1202 đăng nhập back-office                | Xong (Google bị từ chối ở back-office)                                                           |
| US-1203 quên mật khẩu nội bộ                 | Xong                                                                                             |

- CMP-01 ô Consent: Xong cho register (`policyVersion` phải bằng `PRIVACY_POLICY_VERSION`) và `set-password`; thiếu cho Google.
- CMP-02 bằng chứng Consent: Xong. Bảng `consents` lưu `policy_version`, `channel`, `purpose`. `ip_hmac` để `null` tới khi có hạ tầng HMAC.
- ADR 0022: xong vai trò cố định, kích hoạt bằng link, đăng ký; còn lời mời, endpoint đổi mật khẩu, `session_version` ở `logout-all`.
- ADR 0026: một phần (Google, Ticket 104 và đợt phát hành phối hợp còn treo).

## Cơ chế bảo mật

- **Mật khẩu**: argon2 với tham số mặc định của thư viện. Tài khoản tạo qua Google nhận hash ngẫu nhiên.
- **JWT**: payload gồm `sub`, `email`, `role`, `sessionVersion`. `JwtStrategy` đọc dòng DB ở mỗi request và từ chối nếu trạng thái khác `ACTIVE`, `sessionVersion` hoặc `role` lệch. Chưa có cache, nên mỗi request đã xác thực tốn một truy vấn PostgreSQL.
- **Refresh token**: 32 byte ngẫu nhiên, DB chỉ lưu SHA-256.
  - Xoay vòng trong transaction, khoá dòng `users` bằng `SELECT FOR UPDATE`, chiếm token bằng update có điều kiện.
  - Dùng lại token đã thu hồi, hoặc thua cuộc đua chiếm token, sẽ thu hồi mọi refresh token của người dùng và trả 401.
- **Link email**: 32 byte ngẫu nhiên, chỉ lưu SHA-256. Mỗi loại chỉ một link còn hiệu lực. Link được dùng trong cùng transaction với việc đặt mật khẩu. Hash argon2 chạy trước transaction nên lỗi hash không làm mất link.
- **Google**: `verifyIdToken` với `audience = GOOGLE_CLIENT_ID`; bắt buộc `sub`, `email`, `email_verified === true`. Liên kết qua `users.google_subject`; lệch subject trả 401.
- **Rate limit**: `ThrottlerModule` dùng store trong bộ nhớ. `EmailThrottlerGuard` giữ một `Map` theo `route:email` (không có email thì theo IP), 1 request/phút. Chưa dùng Redis.
- **Log**: chỉ ghi log khi gửi mail lỗi (`registration.service.ts`, `password-reset.service.ts`). Chưa kiểm xem object lỗi có chứa email hay không. Chưa có che PII tập trung (`05-auth-security.md` §9 đã ghi nhận).

## Kiểm thử

**Unit**: 13 spec, 111 test, pass trong 1,77 giây. Chia theo spec:

| Spec                      | Test |
| ------------------------- | ---- |
| `session.service`         | 20   |
| `set-password.service`    | 11   |
| `registration.service`    | 9    |
| `auth.service`            | 6    |
| `email-throttler.guard`   | 5    |
| `token.service`           | 4    |
| `email-token.model`       | 4    |
| `jwt.strategy`            | 4    |
| `password-reset.service`  | 4    |
| `email-link.service`      | 4    |
| `google-login.service`    | 3    |
| `password.service`        | 3    |
| `current-account.service` | 2    |

**Coverage unit của `auth/**`**: statements 65,6%, branches 74,1%, functions 56,3%, lines 65,1%.

- Service đạt 92–98% lines. Thấp nhất là `google-login.service` với 76,9% lines và 68% branches.
- Controller, DTO, repository Prisma, `auth.module.ts` và util cookie đạt 0% ở unit. Các phần này được e2e phủ.

**E2E**: 77 test.

- `test/shared/auth` (68):

  | Spec              | Test |
  | ----------------- | ---- |
  | `set-password`    | 18   |
  | `login`           | 10   |
  | `register`        | 8    |
  | `google`          | 8    |
  | `rate-limiting`   | 7    |
  | `refresh`         | 5    |
  | `forgot-password` | 5    |
  | `logout`          | 4    |
  | `me`              | 3    |

- `test/admin/auth/roles.e2e-spec.ts` (9).
- Không chạy riêng trong lần đọc này. Lần chạy đầy đủ gần nhất trên `be_demo_test` trong phiên: 322 pass, 8 skip.

**Truy vết**: chỉ BR-AUTH-07, BR-AUTH-08, US-1202 xuất hiện trong tên test. Các mã còn lại chỉ nằm trong `docs/canonical/testing/traceability.md`, nên grep theo mã luật không tìm ra test.

## Việc còn mở

| Ticket | Nội dung                                                                                            | Trạng thái |
| ------ | --------------------------------------------------------------------------------------------------- | ---------- |
| 97     | Mời Staff qua email, đổi email Staff, bảng "Lần khoá", `disableAccount`; chặn 101                   | todo       |
| 98     | Google kích hoạt Customer `PENDING` và thu Consent                                                  | todo       |
| 100    | `/me` cho mọi tài khoản, `PUT /me/password`, `logout-all` tăng `session_version`, bỏ `GET /auth/me` | todo       |
| 101    | Back-office xem, khoá Customer (cần 97)                                                             | todo       |
| 104    | Chuyển dữ liệu auth cũ (Customer `ACTIVE` chưa xác minh thành `PENDING`)                            | todo       |
| 86     | Clock port thay `new Date()` (ảnh hưởng test TTL)                                                   | todo       |
| 89     | Audit log back-office                                                                               | todo       |
| 57     | Lint quyền sở hữu bảng `users`                                                                      | todo       |

Đã xong: 94 (hai vai trò cố định), 96 (link email dùng chung, `set-password`), 99 (`X-Client-Surface`), 103 (đăng ký bằng link và Consent).

## Rủi ro và đề xuất

| #   | Rủi ro                                                                                              | Mức                 | Đề xuất                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | Rate limit trong bộ nhớ, sai khi chạy nhiều instance. Fallback theo IP gộp mọi client sau cùng NAT. | Cao trước khi scale | Chuyển store Throttler và `EmailThrottlerGuard` sang Redis, chọn rõ hành vi khi Redis lỗi (fail-closed cho login). |
| 2   | Google tạo Customer không có Consent, dùng số điện thoại giả                                        | Cao (pháp lý)       | Ưu tiên Ticket 98 trước khi bật Google ở production.                                                               |
| 3   | `logout-all` không vô hiệu access token đang sống; chưa có đổi mật khẩu                             | Trung bình          | Làm Ticket 100.                                                                                                    |
| 4   | Mỗi request xác thực đọc PostgreSQL                                                                 | Thấp hiện tại       | Đo tải trước; nếu cần thì cache `sessionVersion` ngắn hạn.                                                         |
| 5   | Log lỗi mail có thể chứa email                                                                      | Thấp, chưa xác minh | Kiểm object lỗi của mailer; che email trước khi log.                                                               |
| 6   | Truy vết test mỏng                                                                                  | Thấp                | Thêm tiền tố mã luật vào tên test e2e auth theo mẫu `test/admin/voucher/vouchers.e2e-spec.ts`.                     |
| 7   | `google-login.service` có branch coverage thấp nhất                                                 | Thấp                | Bổ sung unit test khi làm Ticket 98.                                                                               |

## Cập nhật 2026-12-10

Đối chiếu `dev` @ `5f7bc8a`, sau khi Ticket 98 merge (#259). Phần trên giữ nguyên như lúc viết. Mức dùng như trên: Xong, Một phần, Chưa có. Thứ tự phát hành của loạt Auth: [README kế hoạch](../../plan/README.md#thứ-tự-thực-hiện).

### Đính chính

Bảng unit test theo spec ở mục Kiểm thử đếm thiếu: cộng lại chỉ 79, trong khi tổng 111 là đúng. Số đúng lúc viết: `session.service` 24, `set-password.service` 22, `registration.service` 14, `email-token.model` 9, `password-reset.service` 7, `auth.service` 6, `jwt.strategy` 5, `email-throttler.guard` 5, `email-link.service` 5, `token.service` 4, `google-login.service` 4, `password.service` 3, `current-account.service` 3.

### Còn thiếu chính

| Mục lúc viết                                                         | Hiện tại                                                                                                                   |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Google chưa thu Consent, số điện thoại giả, chưa kích hoạt `PENDING` | Xong (Ticket 98). Số điện thoại giả `0000000000` chỉ còn ở `createStaff` cho Tài khoản nội bộ; Ticket 97 thay bằng Lời mời |
| Chưa có `PUT /me/password`; `logout-all` chưa tăng `session_version` | Chưa có, không đổi (Ticket 100)                                                                                            |
| Chưa có mời Quản lý shop qua email                                   | Chưa có, không đổi (Ticket 97)                                                                                             |
| Chưa có hash email ẩn danh (BR-AUTH-09)                              | Chưa có, không đổi (Ticket 36)                                                                                             |

### Luật nghiệp vụ

| Mã                             | Lúc viết         | Hiện tại                                                                                                                           |
| ------------------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| BR-AUTH-01, 02, 04, 07, 08, 10 | Xong             | Xong, không đổi                                                                                                                    |
| BR-AUTH-03                     | Một phần         | Một phần, không đổi                                                                                                                |
| BR-AUTH-05                     | Một phần         | Một phần, không đổi                                                                                                                |
| BR-AUTH-06                     | Một phần         | Một phần, không đổi: thiếu `logout-all` tăng `session_version`, đổi mật khẩu (100), đổi email bởi Admin (97), ẩn danh hoá (36)     |
| BR-AUTH-09                     | Chưa có          | Chưa có (Ticket 36)                                                                                                                |
| BR-AUTH-11                     | Một phần         | Một phần: `set-password` và Google đều đòi Consent khi chưa có bằng chứng; còn chuyển dữ liệu cũ (Ticket 104). Traceability `PASS` |
| CMP-01 ô Consent               | Thiếu cho Google | Xong: Google tạo mới hoặc kích hoạt `PENDING` thiếu đồng ý trả `400 consent_required`                                              |
| CMP-02 bằng chứng Consent      | Xong             | Xong; Google ghi kênh `SIGNUP` khi tạo mới, `ACCOUNT` khi kích hoạt                                                                |
| ADR 0022                       | Một phần         | Một phần, không đổi: còn Lời mời (97), đổi mật khẩu và `session_version` ở `logout-all` (100)                                      |
| ADR 0026                       | Một phần         | Một phần: phần Google xong; còn Ticket 104 và đợt phát hành phối hợp                                                               |

### User story

| User story                       | Lúc viết | Hiện tại                                                                                    |
| -------------------------------- | -------- | ------------------------------------------------------------------------------------------- |
| US-501, US-503, US-1202, US-1203 | Xong     | Xong, không đổi                                                                             |
| US-502 đăng nhập Google          | Một phần | Xong (Ticket 98); nhánh email của Tài khoản Đã ẩn danh thuộc Ticket 36. Traceability `PASS` |
| US-507, US-1204 đổi mật khẩu     | Chưa có  | Chưa có (Ticket 100)                                                                        |
| US-508, US-1205 đăng xuất        | Một phần | Một phần, không đổi (Ticket 100)                                                            |
| US-1001, US-1201 Lời mời         | Chưa có  | Chưa có (Ticket 97)                                                                         |

### Kiểm thử

- Unit: 13 spec, 133 test pass. Theo spec: `google-login.service` 26, `session.service` 24, `set-password.service` 22, `registration.service` 14, `email-token.model` 9, `password-reset.service` 7, `auth.service` 6, `jwt.strategy` 5, `email-throttler.guard` 5, `email-link.service` 5, `token.service` 4, `password.service` 3, `current-account.service` 3.
- Coverage unit của `auth/**`: statements 67,9%, branches 75,1%, functions 57,5%, lines 67,3%. `google-login.service` 100% lines, 92,5% branches.
- E2E: 83 test; thêm `test/shared/auth/auth-google-activation.e2e-spec.ts` (6 test). CI của #259 đạt.
- Truy vết: thêm `US-502` và `BR-AUTH-11` vào tên test làm bằng chứng.

### Việc còn mở

| Ticket                        | Hiện tại                 |
| ----------------------------- | ------------------------ |
| 98                            | Xong (#259)              |
| 97, 100, 101, 104, 86, 89, 57 | Chưa có, không đổi       |
| 107                           | Ticket mới cho rủi ro #1 |

### Rủi ro

| #   | Lúc viết            | Hiện tại                                                                                                    |
| --- | ------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1   | Cao trước khi scale | Không đổi; Ticket 107 nhận cả store Redis lẫn fallback theo IP sau NAT                                      |
| 2   | Cao (pháp lý)       | Đã xử lý (Ticket 98)                                                                                        |
| 3   | Trung bình          | Không đổi (Ticket 100)                                                                                      |
| 4   | Thấp hiện tại       | Không đổi; chỉ làm khi đo tải thấy cần                                                                      |
| 5   | Thấp, chưa xác minh | Không đổi; Ticket 100 có mục kiểm và che email                                                              |
| 6   | Thấp                | Một phần: thêm US-502, BR-AUTH-11; các mã khác gắn khi Ticket sửa test đó (`testing/strategy.md` §Tên test) |
| 7   | Thấp                | Đã xử lý: `google-login.service` 100% lines, 92,5% branches                                                 |

## Tài liệu API

Đối chiếu `dev` @ `e9452b2` (sau #265, #266) và `docs/openapi/openapi.json`. Mục này thay bảng Endpoint ở trên: `GET /auth/me` đã bỏ, thay bằng `GET /me`, và đã có `PUT /me/password`.

### Quy ước chung

- **Base URL**: `/api/v1`. Body gửi và nhận là JSON.
- **Access token**: header `Authorization: Bearer <accessToken>`, sống 15 phút (`JWT_ACCESS_TTL`). Endpoint ghi "Đăng nhập" ở cột Bảo vệ cần header này.
- **Refresh token**: cookie `refresh_token` (`REFRESH_TOKEN_COOKIE_NAME`), `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth`, sống 7 ngày. Client không đọc được cookie này; trình duyệt tự gửi khi gọi `/api/v1/auth/*`. Gọi từ origin khác phải bật `credentials: 'include'`.
- **`X-Client-Surface`**: `storefront` hoặc `backoffice`. Chỉ `login` và `google` đọc header này. Thiếu hoặc sai giá trị trả 400. Customer chỉ đăng nhập ở `storefront`; Staff, Admin chỉ ở `backoffice` (BR-AUTH-08).
- **Mật khẩu hợp lệ** (BR-AUTH-03): tối thiểu 15 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.
- **Field lạ** trong body trả 400 (`forbidNonWhitelisted`).
- **Lỗi** dùng chung `ErrorResponseDto`:

  ```json
  { "statusCode": 400, "message": "Consent to the current privacy policy is required", "code": "consent_required", "requestId": "7c9e6679-…" }
  ```

  `message` là mảng khi validate DTO thất bại. `code` chỉ có ở vài lỗi; client rẽ nhánh theo `code`, không theo `message`. Các giá trị: `invalid_link`, `consent_required`, `password_not_set`, `current_password_incorrect`.

- **429** khi vượt rate limit, ở mọi endpoint.

### Tổng quan

| Tính năng                                      | Method, URL                           | Bảo vệ             | Throttle                  | Thành công               |
| ---------------------------------------------- | ------------------------------------- | ------------------ | ------------------------- | ------------------------ |
| Đăng ký Customer                               | `POST /api/v1/auth/register`          | công khai          | 20/phút IP + 1/phút email | `202` thông điệp         |
| Gửi lại Link kích hoạt                         | `POST /api/v1/auth/resend-activation` | công khai          | 20/phút IP + 1/phút email | `200` thông điệp         |
| Đặt mật khẩu qua link (kích hoạt hoặc đặt lại) | `POST /api/v1/auth/set-password`      | công khai          | 5/phút                    | `200` token + cookie     |
| Quên mật khẩu                                  | `POST /api/v1/auth/forgot-password`   | công khai          | 20/phút IP + 1/phút email | `200` thông điệp         |
| Đăng nhập email, mật khẩu                      | `POST /api/v1/auth/login`             | `X-Client-Surface` | 5/phút                    | `200` token + cookie     |
| Đăng nhập Google                               | `POST /api/v1/auth/google`            | `X-Client-Surface` | 5/phút                    | `200` token + cookie     |
| Làm mới access token                           | `POST /api/v1/auth/refresh`           | cookie refresh     | 20/phút                   | `200` token + cookie mới |
| Đăng xuất phiên hiện tại                       | `POST /api/v1/auth/logout`            | Đăng nhập          | 20/phút                   | `200` thông điệp         |
| Đăng xuất mọi thiết bị                         | `POST /api/v1/auth/logout-all`        | Đăng nhập          | 20/phút                   | `200` thông điệp         |
| Đổi mật khẩu                                   | `PUT /api/v1/me/password`             | Đăng nhập          | 5/phút                    | `200` token + cookie     |
| Xem tài khoản đang đăng nhập                   | `GET /api/v1/me`                      | Đăng nhập          | 20/phút                   | `200` `MeResponseDto`    |

`GET /me` nằm ở module `user-profile`; ghi ở đây vì client gọi nó ngay sau đăng nhập.

### Response dùng chung

**`MessageResponseDto`**: `{ "message": "..." }`

**`LoginResponseDto`**, kèm header `Set-Cookie: refresh_token=...`:

```json
{
  "accessToken": "eyJhbGciOi...",
  "user": { "id": "uuid", "email": "user@example.com", "fullName": "Nguyen Van A", "role": "CUSTOMER", "emailVerified": true }
}
```

`role` thuộc `CUSTOMER`, `STAFF`, `ADMIN`. `fullName` là `null` khi Staff được mời chưa điền họ tên.

### Đăng ký Customer

`POST /api/v1/auth/register`

| Param           | Kiểu         | Bắt buộc | Ràng buộc, ý nghĩa                                                        |
| --------------- | ------------ | -------- | ------------------------------------------------------------------------- |
| `email`         | string       | có       | email hợp lệ                                                              |
| `fullName`      | string       | có       | không rỗng, tối đa 255 ký tự                                              |
| `consent`       | boolean      | có       | phải `true`: người dùng đã tick ô đồng ý xử lý dữ liệu (CMP-01)           |
| `policyVersion` | string       | có       | phải bằng `PRIVACY_POLICY_VERSION` của backend. **Sẽ bỏ**, xem dưới       |
| `locale`        | `vi` \| `en` | có       | ngôn ngữ storefront lúc đăng ký; dùng cho giao diện và email (BR-AUTH-10) |

```json
{ "email": "user@example.com", "fullName": "Nguyen Van A", "consent": true, "policyVersion": "2026-12-01", "locale": "vi" }
```

- `202`: `{ "message": "Check your email to activate your account." }`. Mọi email hợp lệ đều nhận đúng phản hồi này (BR-AUTH-01). Chỉ thư gửi đi khác nhau:
  - Email mới: tạo Customer `PENDING`, ghi Bằng chứng đồng ý kênh `SIGNUP`, gửi Link kích hoạt (24 giờ, dùng một lần).
  - Customer đang `PENDING`: gửi Link kích hoạt mới, link cũ hết hiệu lực.
  - Tài khoản đã hoạt động, bị vô hiệu hoá hoặc tài khoản nội bộ: không đổi gì, gửi thư báo kèm link quên mật khẩu.
- `400`: sai định dạng; `code: consent_required` khi `consent` khác `true` hoặc sai `policyVersion`.

Không có mật khẩu hay số điện thoại: mật khẩu đặt qua Link kích hoạt (ADR 0022). Số điện thoại và địa chỉ thu ở Hồ sơ (`PATCH /me`, `/me/addresses`) và lúc Checkout.

**Đã chốt, chưa triển khai (2026-12-10):** bỏ `policyVersion` khỏi `register`, `set-password` và `google`. Backend tự ghi phiên bản đang hiệu lực lúc ghi vào Bằng chứng đồng ý. Đây là breaking change: sau khi deploy, client còn gửi `policyVersion` sẽ nhận 400, nên FE phải bỏ trường này cùng đợt.

### Gửi lại Link kích hoạt

`POST /api/v1/auth/resend-activation`

| Param   | Kiểu          | Bắt buộc |
| ------- | ------------- | -------- |
| `email` | string, email | có       |

- `200`: `{ "message": "If the email belongs to an account awaiting activation, a new activation link has been sent." }` cho mọi email. Chỉ Customer `PENDING` nhận thư. Không ghi Bằng chứng đồng ý.
- `400`: email sai định dạng.

### Đặt mật khẩu qua link

`POST /api/v1/auth/set-password`. Dùng cho Link kích hoạt và Link đặt lại mật khẩu. Thành công thì đăng nhập luôn.

| Param           | Kiểu    | Bắt buộc | Ràng buộc, ý nghĩa                                         |
| --------------- | ------- | -------- | ---------------------------------------------------------- |
| `token`         | string  | có       | token thô lấy từ link trong email                          |
| `password`      | string  | có       | đúng luật mật khẩu                                         |
| `consent`       | boolean | không    | chỉ gửi sau khi nhận `consent_required` với Link kích hoạt |
| `policyVersion` | string  | không    | đi kèm `consent`. **Sẽ bỏ** như ở `register`               |

```json
{ "token": "9f86d081884c7d65...", "password": "NewAbcde@123456789" }
```

- `200`: `LoginResponseDto` + cookie refresh. Đặt lại mật khẩu thu hồi mọi phiên cũ.
- `400`:
  - `code: invalid_link`: link sai, đã dùng, hết hạn, bị link mới thay, hoặc không hợp lệ cho tài khoản.
  - `code: consent_required`: Link kích hoạt của tài khoản chưa có Bằng chứng đồng ý. Link **chưa** bị dùng; client hiện ô đồng ý rồi gửi lại cùng `token` kèm `consent: true`. Đồng ý được ghi kênh `ACCOUNT`.

### Quên mật khẩu

`POST /api/v1/auth/forgot-password`

| Param   | Kiểu          | Bắt buộc |
| ------- | ------------- | -------- |
| `email` | string, email | có       |

- `200`: `{ "message": "If the email exists, a password reset link has been sent." }` cho mọi email. Link đặt lại sống 1 giờ, dùng một lần (BR-AUTH-04). Customer `PENDING` nhận Link kích hoạt thay vì link đặt lại. Tài khoản bị vô hiệu hoá, tài khoản nội bộ `PENDING` và email không tồn tại không nhận thư.
- `400`: email sai định dạng.

### Đăng nhập email, mật khẩu

`POST /api/v1/auth/login`. Header bắt buộc `X-Client-Surface`.

| Param      | Kiểu          | Bắt buộc |
| ---------- | ------------- | -------- |
| `email`    | string, email | có       |
| `password` | string        | có       |

```json
{ "email": "user@example.com", "password": "Abcde@123456789" }
```

- `200`: `LoginResponseDto` + cookie refresh.
- `400`: sai định dạng, thiếu hoặc sai `X-Client-Surface`.
- `401`: sai thông tin đăng nhập, tài khoản không hoạt động, loại tài khoản không hợp Surface, hoặc email chưa xác minh (chỉ báo sau khi đúng mật khẩu). Không khoá tài khoản khi sai nhiều lần, chỉ rate limit (BR-AUTH-07).

### Đăng nhập Google

`POST /api/v1/auth/google`. Header bắt buộc `X-Client-Surface`; `backoffice` luôn trả 401.

| Param           | Kiểu         | Bắt buộc | Ràng buộc, ý nghĩa                                        |
| --------------- | ------------ | -------- | --------------------------------------------------------- |
| `idToken`       | string       | có       | Google ID token từ Google Identity Services               |
| `consent`       | boolean      | không    | chỉ gửi sau khi nhận `consent_required`                   |
| `policyVersion` | string       | không    | phiên bản chính sách đã hiển thị cùng ô đồng ý. **Sẽ bỏ** |
| `locale`        | `vi` \| `en` | không    | chỉ dùng khi tạo tài khoản mới; mặc định `vi`             |

- `200`: `LoginResponseDto` + cookie refresh. Tạo Customer mới (đồng ý kênh `SIGNUP`), kích hoạt Customer `PENDING` (kênh `ACCOUNT`), hoặc đăng nhập tài khoản đã liên kết.
- `400`: sai định dạng, sai Surface; `code: consent_required` khi tài khoản mới hoặc `PENDING` chưa có đồng ý hợp lệ.
- `401`: token Google sai hoặc email Google chưa xác minh, tài khoản không được phép, lệch Google subject, hoặc Surface `backoffice`.

**Đã chốt, chưa triển khai (2026-12-10):** bỏ `policyVersion` ở endpoint này như ở `register` và `set-password`.

### Làm mới access token

`POST /api/v1/auth/refresh`. Không body; đọc cookie `refresh_token`.

- `200`: `{ "accessToken": "..." }` + cookie refresh mới. Token cũ bị thu hồi (xoay vòng).
- `401`: thiếu, sai, hết hạn hoặc dùng lại token. Dùng lại token đã thu hồi sẽ thu hồi mọi refresh token của người dùng.

### Đăng xuất

`POST /api/v1/auth/logout`. Không body. Thu hồi refresh token của phiên này và xoá cookie.

- `200`: `{ "message": "Logged out" }`.
- `401`: thiếu, sai hoặc hết hạn access token.

`POST /api/v1/auth/logout-all`. Không body. Mọi access token và refresh token của người dùng hết hiệu lực, cookie bị xoá.

- `200`: `{ "message": "Logged out of all devices" }`.
- `401`: như trên.

### Đổi mật khẩu

`PUT /api/v1/me/password`. Mọi loại tài khoản.

| Param             | Kiểu   | Bắt buộc | Ràng buộc          |
| ----------------- | ------ | -------- | ------------------ |
| `currentPassword` | string | có       | không rỗng         |
| `newPassword`     | string | có       | đúng luật mật khẩu |

```json
{ "currentPassword": "OldAbcde@123456789", "newPassword": "NewAbcde@123456789" }
```

- `200`: `LoginResponseDto` + cookie refresh mới. Mọi phiên khác kết thúc; trình duyệt này nhận cặp token mới.
- `400`: sai định dạng; `code: current_password_incorrect`; `code: password_not_set` khi tài khoản chưa có mật khẩu (dùng quên mật khẩu để đặt).
- `401`: chưa đăng nhập, hoặc phiên vừa bị kết thúc (logout-all, đặt lại mật khẩu, bị vô hiệu hoá).

### Xem tài khoản đang đăng nhập

`GET /api/v1/me`. Không param.

- `200`: `MeResponseDto`:

  | Trường                                    | Có ở          | Ý nghĩa                                     |
  | ----------------------------------------- | ------------- | ------------------------------------------- |
  | `id`, `email`, `fullName`                 | mọi tài khoản | `fullName` có thể `null` với Staff được mời |
  | `accountType`                             | mọi tài khoản | `CUSTOMER`, `STAFF`, `ADMIN`                |
  | `phone`, `interfaceLocale`, `emailLocale` | Customer      |                                             |
  | `hasPassword`, `googleLinked`             | Customer      | đã có mật khẩu; đã liên kết Google          |
  | `role`, `permissions`                     | Staff, Admin  | vai trò cố định và danh sách quyền          |

- `401`: thiếu, sai hoặc hết hạn access token.
