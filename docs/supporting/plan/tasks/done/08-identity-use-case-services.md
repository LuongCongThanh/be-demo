---
status: done
pr: #76
blocked-by: [07-identity-module]
---

# Spec 08: Tách `AuthService` theo use case

## Yêu cầu

Branch: `refactor/identity-use-case-services`

### Problem Statement

`AuthService` dài 488 dòng và gánh bốn việc khác nhau: đăng ký và xác thực email, phiên đăng nhập, quên mật khẩu, hồ sơ. Spec của nó dài 823 dòng. Muốn sửa luật phiên thì phải đọc qua cả luật đăng ký, và mỗi test phải dựng đủ năm dependency, kể cả khi use case đó không dùng tới.

### Solution

Tách thành bốn service trong `modules/identity/services/auth/`. Mỗi service ứng với một use case và chỉ inject những gì use case đó cần. Controller gọi đúng service. Route, response và hành vi giữ nguyên.

### User Stories

1. As a developer changing session rules (refresh rotation, reuse detection), I want them in one session service, so that I don't read registration code.
2. As a developer changing registration/verify-email rules, I want one registration service, so that all BR around email verification is local.
3. As a developer changing password reset, I want one password-reset service, so that token claim + session revocation are in one place.
4. As a test author, I want each spec to set up only the dependencies its use case uses, so that tests are short and failures point at one use case.
5. As a reviewer, I want existing assertions to pass unchanged after being split across specs, so that I trust behavior did not change.
6. As a FE developer, I want routes, Swagger and responses unchanged.

### Implementation Decisions

1. Bốn service:
   - `RegistrationService`: register, verifyEmail, resendVerification, cùng hằng số `MAX_VERIFY_ATTEMPTS`, `GENERIC_RESEND_MESSAGE`.
   - `SessionService`: login, refreshToken, logout, logoutAll, phát hiện refresh token bị dùng lại, `signAccessToken` (private).
   - `PasswordResetService`: forgotPassword, resetPassword, hằng số `GENERIC_FORGOT_PASSWORD_MESSAGE`.
   - `AccountProfileService`: getMe, getCustomerProfile.
2. `AuthService` bị xoá; không giữ facade.
3. `sendBestEffort` (gửi mail mà không làm hỏng request) trở thành một helper nội bộ của module, dùng chung cho registration và password-reset.
4. `PasswordService` và `TokenService` giữ nguyên; đây là các module sâu dùng chung.
5. `AuthController` (register, verify, resend, login, refresh, logout, logoutAll, forgot, reset, getMe) inject cả bốn service; `MeController` (chỉ `getCustomerProfile`) inject `AccountProfileService`.
6. `IdentityModule` không đổi `exports`.

### Testing Decisions

- Test hành vi qua interface public của từng service, không test hàm private.
- `auth.service.spec.ts` được tách theo các khối `describe` sẵn có: register/verifyEmail/resendVerification → registration; login/refreshToken/logout/logoutAll → session; forgotPassword/resetPassword → password-reset; getMe → account-profile. **Không sửa assertion**, chỉ đổi phần setup.
- Có thể thêm test cho `getCustomerProfile` nếu trước đây chưa có, nhưng ghi riêng vào report.
- Kế thừa từ task 06/07: e2e không sửa assertion, Swagger `jq -S` diff rỗng.

### Acceptance Criteria

- [x] AC1: `services/auth/auth.service.ts` và `auth.service.spec.ts` không còn tồn tại; có 4 service mới, mỗi service kèm spec.
- [x] AC2: Không service nào inject dependency mà nó không dùng (kiểm bằng `lint` + đọc constructor).
- [x] AC3: Tổng số unit test ≥ trước. Các test cũ pass mà không sửa assertion.
- [x] AC4: `lint`, `typecheck`, `test`, `test:e2e` xanh; e2e chỉ được đổi đường import (`MAX_VERIFY_ATTEMPTS`).
- [x] AC5: Swagger `jq -S` diff rỗng (so với sau task 07).
- [x] AC6: Không file service nào trong `services/auth/` dài quá 250 dòng.

### Out of scope

`@Authorize` (#3), đổi logic hoặc luật nghiệp vụ, đổi DTO.

## Kế hoạch

### Guide 08: Tách `AuthService` theo use case (`guide.md`)

#### Đích

```text
src/modules/identity/services/auth/
├── registration.service.ts       (+ spec)
├── session.service.ts            (+ spec)
├── password-reset.service.ts     (+ spec)
├── account-profile.service.ts    (+ spec)
├── send-best-effort.ts           # helper nội bộ, không phải provider
├── password.service.ts           # giữ nguyên
└── token.service.ts              # giữ nguyên
```

#### Cách làm

1. Mỗi lần tách một service: tạo class mới, **cắt** method (kể cả method private đi kèm) khỏi `AuthService`, rồi cho controller gọi service mới. Chạy test sau mỗi lần cắt.
2. Spec: chuyển nguyên khối `describe`, đổi `new AuthService(...)` hoặc `Test.createTestingModule` sang service mới, và xoá mock không dùng. **Không đụng vào `expect`.**
3. Đặt tên theo use case, không theo kỹ thuật (`SessionService`, không phải `JwtService2`).

#### Gợi ý

- `sendBestEffort` chỉ là try/catch kèm log. Viết thành hàm thuần nhận `logger`, không cần `@Injectable`.
- Nếu một method cần cả Session lẫn Registration thì dấu hiệu là đang tách sai ranh giới. Dừng lại và ghi vào report.

#### Bẫy

- Logger context: `new Logger(AuthService.name)` sẽ đổi thành tên service mới. Thay đổi này chấp nhận được (chỉ ảnh hưởng log); ghi vào report.
- Không tạo barrel `index.ts`.

### Plan 08: Tách `AuthService` theo use case (`plan.md`)

Branch: `refactor/identity-use-case-services`, tạo từ `dev` sau khi merge 07. Một PR; mỗi service nên là một commit (`refactor: extract SessionService from AuthService`…) để review từng phần.

Hướng dẫn: [guide.md](./08-identity-use-case-services.md#kế-hoạch). Kết quả: [report.md](./08-identity-use-case-services.md#kết-quả).

#### Phân chia (theo `auth.service.ts` hiện tại)

| Method (dòng hiện tại)                                                                                                                              | Đích                    | Inject                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------------------------- |
| `register` (67), `verifyEmail` (133), `claimEmailVerification`, `resendVerification` (213); hằng số `MAX_VERIFY_ATTEMPTS`, `GENERIC_RESEND_MESSAGE` | `RegistrationService`   | Prisma, Password, Token, Mail |
| `login` (231), `refreshToken` (277), `revokeAllSessionsAsReuseDetected`, `logout` (421), `logoutAll` (432), `signAccessToken` (468)                 | `SessionService`        | Prisma, Password, Token, Jwt  |
| `forgotPassword` (344), `resetPassword` (364), `claimPasswordResetToken`, `applyPasswordReset`; hằng số `GENERIC_FORGOT_PASSWORD_MESSAGE`           | `PasswordResetService`  | Prisma, Password, Token, Mail |
| `getMe` (439), `getCustomerProfile` (454)                                                                                                           | `AccountProfileService` | Prisma                        |
| `sendBestEffort` (481)                                                                                                                              | helper nội bộ           | —                             |

Cột "Inject" chỉ là dự đoán; đọc code thật rồi bỏ những dependency không dùng.

| `describe` trong spec (dòng)                                   | Spec mới                          |
| -------------------------------------------------------------- | --------------------------------- |
| register (89), verifyEmail (219), resendVerification (369)     | `registration.service.spec.ts`    |
| login (419), refreshToken (509), logout (790), logoutAll (812) | `session.service.spec.ts`         |
| forgotPassword (660), resetPassword (697)                      | `password-reset.service.spec.ts`  |
| getMe (633)                                                    | `account-profile.service.spec.ts` |

#### Các bước

1. [ ] Ghi metric "trước": số unit test, số dòng `auth.service.ts`/spec, Swagger.
2. [ ] Tách lần lượt từng service theo thứ tự ít rủi ro trước: account-profile → password-reset → registration → session. Sau mỗi service, chạy `test` + `test:e2e`.
3. [ ] Chuyển các khối `describe` tương ứng sang spec mới; thu gọn setup; giữ nguyên assertion.
4. [ ] Sửa `AuthController` (inject 4 service, gồm `AccountProfileService` cho `getMe`)/`MeController` (chỉ `AccountProfileService`) và `providers` trong `IdentityModule`. Xoá `AuthService`.
5. [ ] Sửa import hằng số trong `test/auth-verify-email.e2e-spec.ts` (`MAX_VERIFY_ATTEMPTS`) và các e2e khác import `auth.service`.
6. [ ] Kiểm AC1–AC6; ghi metric "sau" (kể cả token: `npm run tokens -- <sessionId> --md`); chạy `/code-review` rồi `/ship`.
7. [ ] Sau khi merge: viết `report.md`, `status: done`.

#### Rủi ro

- **Transaction** (`register`, `verifyEmail`, `applyPasswordReset`) dùng `prisma.$transaction`; phải chuyển nguyên khối, không tách ra giữa chừng.
- **Spec dùng chung fixture/mock** ở đầu file (dòng 1–88): copy phần cần dùng vào từng spec; chỉ tạo helper test chung khi ≥ 3 spec dùng giống hệt nhau.
- **Phụ thuộc chéo** (vd. reset password thu hồi phiên): gọi `TokenService` trực tiếp, không inject `SessionService`, để tránh hai service phụ thuộc vòng vào nhau.

## Kết quả

### Report 08: Tách `AuthService` theo use case (`report.md`)

Trạng thái: **done** · PR #76.

#### Đã làm

- Tách `AuthService` thành `RegistrationService`, `SessionService`, `PasswordResetService`, `AccountProfileService` trong `services/auth/`; xoá `AuthService` và spec cũ, không giữ facade.
- `sendBestEffort` thành hàm thuần `send-best-effort.ts` nhận `logger`.
- `auth.service.spec.ts` chia thành bốn spec theo `describe`; các dòng `expect` không đổi (96 dòng, so bằng multiset). Setup chỉ còn mock cần dùng.
- `AuthController` inject cả bốn service, `MeController` chỉ inject `AccountProfileService`; `IdentityModule` đổi `providers`, `exports` giữ nguyên.
- Hằng số và interface đi theo service dùng chúng: `MAX_VERIFY_ATTEMPTS`, `GENERIC_RESEND_MESSAGE` ở registration; `GENERIC_FORGOT_PASSWORD_MESSAGE` ở password-reset; `LoginResult`, `RefreshTokenResult` ở session. E2E chỉ đổi import `MAX_VERIFY_ATTEMPTS`.

#### Kết quả

Chi tiết: [metric.md](./08-identity-use-case-services.md#kết-quả). Lint, typecheck, build, 240 unit test, 175 e2e test xanh; Swagger `jq -S` diff rỗng.

#### Quyết định lệch kế hoạch

- Branch tên `chore/identity-use-case-services` thay vì `refactor/...`: hook pre-push chỉ cho `feature|fix|chore|docs|hotfix`.
- Logger context của `RegistrationService` và `PasswordResetService` đổi theo tên class (chỉ ảnh hưởng log). `SessionService` không còn logger vì không dùng.
- `AccountProfileService` không có spec riêng cho `getCustomerProfile`; không thêm test mới theo quy tắc dựng lại. Spec của nó chỉ chứa khối `getMe`.
- Sửa ví dụ layout trong `docs/canonical/conventions/coding-style-conventions.md`.

#### Bài học

- Cắt nguyên khối bằng script giữ được transaction và comment nguyên vẹn; typecheck bắt ngay mock bị thiếu khi thu gọn harness.

### Metric 08: Tách `AuthService` theo use case (`metric.md`)

Số liệu đo trên worktree sạch từ `origin/dev` (trước) và nhánh task (sau). E2E "trước" chưa chạy riêng; "sau" chạy trên Postgres 17 + Redis dựng bằng Docker.

| Chỉ số                                         | Trước           | Sau                                  |
| ---------------------------------------------- | --------------- | ------------------------------------ |
| Dòng `auth.service.ts`                         | 488             | 0 (đã xoá)                           |
| Dòng `auth.service.spec.ts`                    | 823             | 0 (đã xoá)                           |
| Service dài nhất trong `services/auth/` (dòng) | 488             | 202 (`registration.service.ts`)      |
| Spec dài nhất (dòng)                           | 823             | 391 (`registration.service.spec.ts`) |
| Dependency inject nhiều nhất / service         | 5               | 4                                    |
| Unit test pass                                 | 240             | 240                                  |
| E2E test pass                                  | 175 (1 skipped) | 175 (1 skipped)                      |
| Swagger diff (`jq -S`)                         | —               | rỗng                                 |
| Assertion bị sửa                               | —               | 0                                    |

#### Token (đo thật)

Đo bằng `npm run tokens -- <sessionId> [--since <ISO>] --md`; cách chia loại xem [metric 07](07-identity-module.md#token-đo-thật). Token viết spec của task này nằm trong phiên `9ceecdea`, đã ghi ở metric 07.

| Loại         | Messages | Input | Cache write | Cache read | Output |
| ------------ | -------- | ----- | ----------- | ---------- | ------ |
| code         |          |       |             |            |        |
| test         |          |       |             |            |        |
| docs         |          |       |             |            |        |
| other        |          |       |             |            |        |
| explore/chat |          |       |             |            |        |
| TOTAL        |          |       |             |            |        |

Token không đo trong lượt này (người thực hiện không chạy `npm run tokens`).
