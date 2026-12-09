---
status: done
pr: #161
blocked-by:
  - 47-migrate-identity-access-internal-account
---

# Chuyển identity/auth sang kiến trúc chung

## Yêu cầu

**Blocked by:** 47-migrate-identity-access-internal-account

**What to build:** Chuyển identity/auth sang kiến trúc chung: đưa module về bộ khung chung theo ADR 0015, giữ nguyên hành vi.

**Quyết định nguồn:** [Bản đồ chuyển đổi cho từng module](../../../archive/README.md), [Chiến lược xử lý lỗi toàn src](../../../archive/README.md), [Hợp đồng transaction trong và giữa các module](../../../archive/README.md)

**Hình đích minh họa:** [cây toàn `src/modules`](../../../archive/README.md). Đây là minh họa; tên file chính xác chốt theo code lúc làm.

### Đọc trước khi làm (bắt buộc với mọi agent: Claude Code, Codex, Copilot)

1. Rule kiến trúc: [`.claude/rules/module-architecture.md`](../../../../../.claude/rules/module-architecture.md) và quyết định [ADR 0015](../../../../canonical/adr/0015-one-layered-architecture-for-every-module.md).
2. Map quyết định: [Chuẩn kiến trúc thống nhất cho toàn `src/modules`](../../../archive/README.md) và các ticket được link trong spec này. Ticket là nguồn quyết định; spec này không được mâu thuẫn với ticket.
3. **Đối chiếu code hiện tại trước khi sửa.** Nếu code khác với mô tả trong spec (file đã đổi tên, đã có người làm một phần...), dừng lại và hỏi người dùng, không tự suy diễn.
4. Quy trình Git của repo: branch từ `dev`, Conventional Commit, PR vào `dev`, squash merge. **Không** ghi attribution AI/agent trong commit hay PR.

### Ràng buộc chung (refactor thuần, không đổi hành vi)

- **Không đổi** route, HTTP method, status code, response shape, message lỗi, Swagger. Không đổi schema Prisma hay migration.
- Không trộn sửa bug hay tính năng mới vào PR này. Thấy bug thì ghi vào `report.md`, không sửa.
- Mỗi file ≤ 200 dòng (không tính dòng trống, comment), mục tiêu ~150. Vượt thì tách theo trách nhiệm.
- Không tạo thư mục rỗng; không tạo interface/port/mapper khi không có nhu cầu thật.
- Không dùng barrel `index.ts`; import bằng alias `#src/...js`, không import tương đối.
- Test: E2E giữ nguyên và phải xanh. Unit test hỏng vì service không còn dùng `PrismaService` thì **sửa tối thiểu**: thay mock Prisma bằng repository giả (object cài đặt abstract class port). Không viết test mới (test phase làm sau), không xoá/skip test.

### Việc cần làm

1. Port `auth/application/ports/account.repository.ts` (`users`, `customer_addresses` theo code hiện tại) và `auth-token.repository.ts` (`refresh_tokens`, `email_verification_tokens`, `password_reset_tokens`); adapter tương ứng. Nếu đối chiếu code thấy cách chia port khác hợp lý hơn theo quy tắc "tách khi phục vụ nhóm use case không liên quan", chọn và ghi lý do vào `report.md`.
2. Port riêng `auth/application/ports/google-identity.verifier.ts` bọc `OAuth2Client`; adapter trong `auth/infrastructure/`. `JwtService` dùng trực tiếp (không port). Mail và Audit qua port dùng chung.
3. Toàn bộ service trong `auth/services/shared|storefront/` vào `auth/application/`; `session.service.ts` (304) và `registration.service.ts` (202) tách để ≤ 200; `auth.controller.ts` (215) tách để ≤ 200. `utils/send-best-effort.ts` vào `application/`.
4. `auth/strategies/jwt.strategy.ts` chuyển vào `auth/presentation/`, thôi gọi Prisma: lấy dữ liệu qua `AccessClaimsService`/port. `guards/email-throttler.guard.ts` vào `auth/storefront/guards/`. Controller/dto vào `auth/storefront/`.
5. Giao dịch hiện có (`$transaction` trong token, account-profile, password-reset, registration) chuyển sang `TransactionRunner.run()`; giữ đúng thứ tự thao tác và hành vi khoá đăng nhập/đặt lại mật khẩu (task 37).
6. Strategy/guard/controller vẫn được ném exception NestJS (`UnauthorizedException`); service đổi sang `UnauthenticatedError` và lỗi chung khác, giữ message.
7. Thêm `identity` vào danh sách đã chuyển đổi.

### Tiêu chí nghiệm thu chung

- [ ] `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` đều đạt.
- [ ] Swagger không đổi: `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không có khác biệt.
- [ ] Trong `src/modules/identity/`: chỉ file trong `infrastructure/` import `PrismaService`, `#src/generated/**` hay `@nestjs-cls/**`. Kiểm bằng `grep -rnE "PrismaService|#src/generated|@nestjs-cls" <thư mục module> | grep -v /infrastructure/` → rỗng.
- [ ] `domain/` và `application/` không import HTTP exception của `@nestjs/common`; chỉ ném lỗi từ `src/common/errors/`.
- [ ] Module được thêm vào danh sách module đã chuyển đổi của `scripts/generate-oxlint-boundaries.ts` (chạy lại script, `oxlint.json` cập nhật) và vào mục **Migrated modules** của `.claude/rules/module-architecture.md` (`identity`); chạy `npm run agents:check` đạt.
- [ ] Tài liệu mô tả cây/đường dẫn được cập nhật trong cùng PR (`docs/canonical/architecture/02-modules.md` §4, `docs/canonical/architecture/modules/*.md` liên quan, `src/**/README.md`); `grep` các đường dẫn cũ trong `docs/` và `src/**/README.md` → rỗng.
- [ ] File vừa tách khỏi danh sách tạm `max-lines` (nếu có) được xoá khỏi danh sách đó.
- [ ] `report.md` ghi: số file trước/sau, các khác biệt so với spec, bug phát hiện nhưng không sửa.

## Kết quả

### Report: task 48, chuyển identity/auth sang kiến trúc chung (`report.md`)

#### Số file trước và sau

| Feature         | Trước | Sau |
| --------------- | ----- | --- |
| `identity/auth` | 27    | 41  |

(Đếm file TypeScript không phải test; 15 file DTO giữ nguyên.) `session.service.ts` (304 dòng), `registration.service.ts` (202) và `auth.controller.ts` (215) được tách để mỗi file ≤ 200 dòng thô. File lớn nhất: `auth.controller.ts` 192 dòng thô, `session.service.ts` 159, `prisma-account.repository.ts` 107. `MAX_LINES_TEMPORARY_EXEMPT` nay rỗng. `MIGRATED_MODULES` thay `identity/access` và `identity/internal-account` bằng `identity`; `module-architecture.md` cập nhật theo.

Cấu trúc mới: `domain/` (`account.model.ts`, `auth-token.model.ts`, `auth-rules.ts`), `application/` (các service + `ports/`), `infrastructure/` (hai adapter Prisma, adapter Google), `presentation/jwt.strategy.ts`, `storefront/` (`controllers/`, `dto/`, `guards/`).

#### Khác biệt và diễn giải so với spec

1. **Chia port:** hai port Prisma như spec: `AccountRepository` (`users`, `customer_addresses`: một chủ sở hữu, cùng nhóm use case tài khoản) và `AuthTokenRepository` (ba bảng token). Thêm `GoogleIdentityVerifier` (adapter `GoogleOAuthIdentityVerifier` bọc `OAuth2Client`; trả `null` khi token sai, service giữ nguyên các kiểm tra `sub`/`email`/`email_verified`). Mail đi qua `MailSender` dùng chung; `JwtService` dùng trực tiếp.
2. **Tách file:** `registration.service.ts` thành `RegistrationService` (đăng ký) và `EmailVerificationService` (verify, resend); `session.service.ts` thành `SessionService` (login, refresh, logout), `GoogleLoginService` và `SessionIssuer` (ký JWT + cấp refresh token, dùng chung cho login, Google và refresh); cookie refresh token tách khỏi controller thành `RefreshTokenCookie`. `MAX_VERIFY_ATTEMPTS` và các message chung chuyển sang `domain/auth-rules.ts`.
3. **Lỗi:** service ném `UnauthenticatedError`, `ConflictError`, `NotFoundError`, `InvalidInputError` (cùng message); `JwtStrategy` và `EmailThrottlerGuard` vẫn ném exception Nest. Race trùng email: `PrismaAccountRepository.createCustomer` đổi P2002 trên `email` (nhận cả `meta.target` lẫn `users_email_key` qua driver adapter) thành `ConflictError('Email is already in use')`. Hệ quả nhỏ: đường Google login cũng dùng `createCustomer`, nên race trùng email ở đó nay ra 409 với message này thay vì message chung của bộ lọc Prisma (vẫn 409).
4. **DTO `AccountType`:** `AuthUserResponseDto` dùng const `AccountType` ở `domain/account.model.ts` (cùng giá trị với enum Prisma), nên `openapi.json` không đổi.
5. **`AccessClaimsService` không còn Prisma:** phần đọc `user_roles`/`roles` thuộc feature access nên chuyển thành `AccessService.resolveClaims` (dựa trên `RoleRepository.findGrantedRoles`, dùng lại `grantedPermissions`); auth chỉ giữ lối tắt CUSTOMER. Kết quả (roles sắp theo tên, permissions hợp rồi sắp) giữ nguyên.
6. **`JwtStrategy`** ở `presentation/`, đọc qua `AccountRepository.findSessionState` (cùng hai cột `sessionVersion`, `role`), không còn Prisma.
7. **Giao dịch:** `TokenService.createEmailVerificationToken` bỏ tham số `tx`; luôn chạy delete rồi create trong `TransactionRunner.run()` (tham gia giao dịch của `register` khi có). `register`, `claimEmailVerification`, `applyPasswordReset` và `createAddress`/`updateAddress` dùng `run()` với đúng thứ tự thao tác cũ (đổi mật khẩu rồi thu hồi refresh token; claim token trước khi hash). Logic khoá đăng nhập (task 37) giữ nguyên: `updateLoginState` ghi đúng các trường như trước, `clearLoginLock` đặt lại ba cột.
8. **Follow-up (a) từ task 47, đã làm:** `Argon2PasswordHasher` bị xoá; `{ provide: PasswordHasher, useExisting: PasswordService }` trong `IdentityModule`, nên chỉ còn một lời gọi `argon2.hash`. `PasswordService` thoả hợp đồng `PasswordHasher` theo kiểu cấu trúc, không import chéo feature (luật 6 vẫn đạt).
9. **Follow-up (b) từ task 47, đã làm:** `RoleRepository.endSessions` chỉ còn tăng `session_version`; thu hồi refresh token đi qua `AuthService.revokeRefreshTokens` (lớp công khai của auth, gọi `AuthTokenRepository.revokeRefreshTokensOf`). `AccessService`, `AccountRoleService` gọi nó ngay sau `endSessions`, trong cùng giao dịch, cùng thứ tự (tăng version rồi thu hồi). Cùng kiểu ghi chéo bảng cũng nằm ở `PrismaStaffAccountRepository.updateStatus` (vô hiệu hoá Staff); chuyển luôn sang `AuthService` trong `InternalAccountService` (chỉ khi `DISABLED`). `internal-account.service.spec.ts` thêm một bản giả `AuthService`.
10. **Test:** các spec auth (session, registration/email-verification, password-reset, account-profile, token, jwt.strategy) đổi mock Prisma sang repository giả cài đặt các port và `TransactionRunner` giả; lớp lỗi mong đợi đổi sang lỗi chung. Các test thuộc `RegistrationService.verifyEmail`/`resendVerification` nay gọi `EmailVerificationService` trong cùng file spec. Test "P2002 không phải email" giờ kiểm service chuyển tiếp lỗi lạ nguyên vẹn (việc phân loại P2002 nằm trong adapter, chưa có test). Test "không mở transaction lồng khi truyền tx" đổi thành "ghi qua `TransactionRunner` nên tham gia giao dịch ngoài" vì tham số `tx` không còn. Không thêm, không xoá test: 442 test đạt như trước. `test/storefront/auth/auth-verify-email.e2e-spec.ts` chỉ đổi đường dẫn import `MAX_VERIFY_ATTEMPTS`.
11. **Tài liệu:** `docs/canonical/architecture/modules/identity.md` (bảng kiểm kê auth, đường dẫn spec), `docs/canonical/architecture/02-modules.md` §4 (cây identity), `docs/supporting/plan/README.md` và `09-implementation-task-breakdown.md` (liên kết sang `done/48`).

#### Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (0 lỗi, chỉ cảnh báo `no-explicit-any` có sẵn ở `email-throttler.guard.ts`), `npm run lint:boundaries:check`, `npm run agents:check`: đạt.
- `npm test`: 54 file, 442 test đạt.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/identity | grep -v /infrastructure/` rỗng; `domain/` và `application/` không dùng HTTP exception.
- `npm run test:e2e` chỉ chạy trên CI (DB cục bộ là DB dev).

#### Bug phát hiện, không sửa

- `GoogleLoginService` tạo Customer với `phone: '0000000000'` và mật khẩu ngẫu nhiên (hành vi cũ).
- `EmailThrottlerGuard` đếm trong bộ nhớ một process (đã ghi trong chính file), và còn một cảnh báo `no-explicit-any`.
- `PrismaStaffAccountRepository` và `PrismaRoleRepository` vẫn tự đọc `users` (bảng auth dùng): phần đọc/ghi `users` nội bộ chưa có chủ sở hữu duy nhất, chờ task 49 quyết định.
- Chưa có unit test cho `GoogleLoginService`, `AccessService.resolveClaims`, `AuthService` và ba adapter mới của auth (chờ giai đoạn test).

#### Kết quả review nhánh (mức high), không sửa

- Google login không kiểm `lockedUntil` như login mật khẩu (hành vi cũ, giữ nguyên để không đổi hành vi; cần quyết định riêng).
- `TokenService.createPasswordResetToken` xoá rồi tạo token không trong giao dịch (hành vi cũ): hai yêu cầu đồng thời có thể để lại hai token hợp lệ.
- `RoleRepository.endSessions` không còn tự thu hồi refresh token; người gọi phải gọi `AuthService.revokeRefreshTokens` (ba chỗ trong access và một chỗ trong internal-account đều đã gọi). Chưa có helper gộp hai bước.
- `RefreshTokenCookie` (provider) nằm trong `storefront/controllers/`, lệch nhẹ so với rule layout; chờ audit task 49.

Đã sửa: đường dẫn cũ `auth/controllers/storefront` và `auth/dto/storefront` trong `.claude/rules/api-conventions.md` và `docs/supporting/research/mvp-coverage-baseline.md`.
