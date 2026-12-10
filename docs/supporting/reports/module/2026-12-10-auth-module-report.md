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
| `session.service`         | 24   |
| `set-password.service`    | 22   |
| `registration.service`    | 14   |
| `email-token.model`       | 9    |
| `password-reset.service`  | 7    |
| `auth.service`            | 6    |
| `jwt.strategy`            | 5    |
| `email-throttler.guard`   | 5    |
| `email-link.service`      | 5    |
| `token.service`           | 4    |
| `google-login.service`    | 4    |
| `password.service`        | 3    |
| `current-account.service` | 3    |

Số theo từng spec đếm bằng `npx vitest run src/modules/auth --reporter=json` (sửa ngày 2026-12-10; bản đầu đếm thiếu, cộng lại chỉ 79).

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
| 107    | Rate limit dùng store Redis chung (rủi ro #1)                                                       | todo       |

Đã xong: 94 (hai vai trò cố định), 96 (link email dùng chung, `set-password`), 99 (`X-Client-Surface`), 103 (đăng ký bằng link và Consent).

## Rủi ro và đề xuất

| #   | Rủi ro                                                                                              | Mức                 | Đề xuất                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Rate limit trong bộ nhớ, sai khi chạy nhiều instance. Fallback theo IP gộp mọi client sau cùng NAT. | Cao trước khi scale | Ticket 107: chuyển store Throttler và `EmailThrottlerGuard` sang Redis, chọn rõ hành vi khi Redis lỗi (fail-closed cho login).                                             |
| 2   | Google tạo Customer không có Consent, dùng số điện thoại giả                                        | Cao (pháp lý)       | Ưu tiên Ticket 98 trước khi bật Google ở production.                                                                                                                       |
| 3   | `logout-all` không vô hiệu access token đang sống; chưa có đổi mật khẩu                             | Trung bình          | Làm Ticket 100.                                                                                                                                                            |
| 4   | Mỗi request xác thực đọc PostgreSQL                                                                 | Thấp hiện tại       | Đo tải trước; nếu cần thì cache `sessionVersion` ngắn hạn.                                                                                                                 |
| 5   | Log lỗi mail có thể chứa email                                                                      | Thấp, chưa xác minh | Ticket 100: kiểm object lỗi của mailer; che email trước khi log.                                                                                                           |
| 6   | Truy vết test mỏng                                                                                  | Thấp                | Theo `testing/strategy.md` §Tên test: không đổi tên hàng loạt; Ticket 98, 100 thêm mã luật vào test auth mà chúng sửa, theo mẫu `test/admin/voucher/vouchers.e2e-spec.ts`. |
| 7   | `google-login.service` có branch coverage thấp nhất                                                 | Thấp                | Bổ sung unit test khi làm Ticket 98.                                                                                                                                       |
