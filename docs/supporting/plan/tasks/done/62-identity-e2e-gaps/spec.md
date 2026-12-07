---
status: done
pr: #199
blocked-by:
  - 58-e2e-ci-gate
---

# E2e cho phần Định danh còn thiếu

**Blocked by:** 58-e2e-ci-gate

**What to build:** E2e cho `POST /auth/google` (Cổng Google thay bằng stub), `PATCH /me`, CRUD `/me/addresses`, CRUD Vai trò (`/admin/roles`, `/admin/permissions`) và gán Vai trò cho tài khoản nội bộ (`/admin/internal-accounts/{accountId}/roles`). Không đổi code trong `src/`.

**Nguồn:** US đăng nhập Google và hồ sơ Khách hàng (task 37), RBAC (task 15–17); ADR 0005; Feature F05 và F06 trong workspace `docs/business-implementation/features.md` ("no e2e for role CRUD/assignment", "no e2e for Google, `PATCH /me`, addresses").

Work Item: `P0-TST-BE-IDN` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Hiện trạng

- Google: `GoogleLoginService` (`src/modules/identity/auth/application/google-login.service.ts`) gọi Port `GoogleIdentityVerifier` (`src/modules/identity/auth/application/ports/google-identity.verifier.ts`), bind `useExisting: GoogleOAuthIdentityVerifier` trong `src/modules/identity/identity.module.ts`. Không có `GOOGLE_CLIENT_ID` thì trả 401 trước khi gọi Port.
- `/me`: `src/modules/identity/auth/storefront/controllers/me.controller.ts`, chỉ cho `CUSTOMER`. `PATCH /me/addresses/:addressId` nhận đủ `CustomerAddressDto` (không phải partial). `isDefault: true` bỏ cờ mặc định của địa chỉ khác. `addressId` không có `ParseUUIDPipe`.
- Vai trò: `src/modules/identity/access/admin/controllers/admin-role.controller.ts`. Đổi Vai trò làm mọi tài khoản mang Vai trò đó phải đăng nhập lại (access token hết hiệu lực, refresh token bị thu hồi). Vai trò `Admin` chỉ đọc; Vai trò hệ thống không đổi tên, không xoá; không gán `Admin` cho tài khoản thứ hai.
- `test/admin/identity/roles.e2e-spec.ts` chỉ test mô hình bốn tác nhân và việc ghi catalog, không test API Vai trò.

## Phạm vi

Theo mục "Quy ước cho 59–64" của [ticket 58](../58-e2e-ci-gate/spec.md). File:

- `test/storefront/auth/auth-google.e2e-spec.ts`
- `test/storefront/auth/me-profile.e2e-spec.ts`
- `test/storefront/auth/me-addresses.e2e-spec.ts`
- `test/admin/identity/admin-roles.e2e-spec.ts`

### Stub Google (ticket này sở hữu)

- `test/support/fake-google-identity-verifier.ts`: class kế thừa `GoogleIdentityVerifier`; map `idToken` → `GoogleIdentity`, token lạ trả `null`; ghi lại `clientId` nhận được.
- `createTestApp` thêm option `googleIdentityVerifier`, dùng `overrideProvider(GoogleIdentityVerifier).useValue(...)`, cùng kiểu option `categoryTranslationClient`.
- `vitest.config.e2e.ts` thêm `test.env: { GOOGLE_CLIENT_ID: 'e2e-google-client-id' }` để local và CI dùng một giá trị. Kiểm `ConfigService` đọc được giá trị này; nếu không, dừng lại hỏi người dùng thay vì sửa `src/`.

### `POST /auth/google`

- [ ] Danh tính mới: 200, `accessToken`, `user.role` là `CUSTOMER`, cookie refresh được đặt; DB có tài khoản với `google_subject` và `email_verified_at`. Đăng nhập lại cùng subject trả cùng tài khoản, không tạo bản trùng.
- [ ] Tài khoản mật khẩu đã xác thực email, cùng email, chưa có subject: được liên kết subject; đăng nhập mật khẩu vẫn chạy.
- [ ] Tài khoản đã liên kết subject khác 401.
- [ ] `emailVerified: false` 401; stub trả `null` 401; thiếu hoặc rỗng `idToken` 400.
- [ ] Email của Staff hoặc Admin 401; Khách hàng `DISABLED` 401; tài khoản local chưa xác thực email 401.
- [ ] Stub nhận đúng `clientId` từ env; access token trả về dùng được với `GET /me`.
- [ ] Không test tài khoản đang bị khoá (`lockedUntil`): thuộc ticket [54](../../wontfix/54-google-login-lock-check/spec.md), test của 54 thêm vào file này. Ticket 54 chuyển `wontfix` ngày 2026-12-07 vì Ticket 95 bỏ khoá đăng nhập.

### `PATCH /me`

- [ ] 200 đổi `fullName`, `phone`, `interfaceLocale`, `emailLocale`; `GET /me` phản ánh; gửi một trường không đổi trường khác.
- [ ] 400: `phone` sai mẫu, locale `fr`, `fullName` quá 255 ký tự, gửi `email` hoặc trường lạ.
- [ ] Không token 401; Staff và Admin 403.

### `/me/addresses`

- [ ] `POST` 201; `GET` chỉ trả địa chỉ của chính mình (Khách hàng khác không thấy).
- [ ] `isDefault: true` khi tạo hoặc sửa: chỉ còn một địa chỉ mặc định.
- [ ] `PATCH` 200 với đủ trường; `PATCH`/`DELETE` địa chỉ của Khách hàng khác 404.
- [ ] `DELETE` 204, xoá lần hai 404.
- [ ] 400: thiếu `provinceCode`, `phone` sai mẫu, vượt độ dài.
- [ ] Không token 401; Staff 403.
- [ ] `addressId` sai định dạng UUID: ghi status thực tế; nếu 500 thì theo quy ước "test lộ lỗi".

### Vai trò và gán Vai trò

- [ ] Quyền: không token 401; `Staff` 403 mọi route; Vai trò chỉ có `ADMINISTRATION_ROLE_VIEW` đọc được nhưng 403 khi tạo; Vai trò chỉ có `ADMINISTRATION_INTERNAL_ACCOUNT_VIEW` đọc Vai trò của tài khoản nhưng 403 khi gán.
- [ ] `GET /admin/permissions` trả đúng các giá trị enum `Permission`.
- [ ] `POST /admin/roles` 201; trùng tên 409; Quyền không có trong enum 400. `GET` danh sách có Vai trò mới; `GET /:id` 200, không tồn tại 404, id sai định dạng 400.
- [ ] `PATCH`: đổi mô tả, Quyền 200; đổi sang tên đã dùng 409; sửa Vai trò `Admin` 409; đổi tên Vai trò `Staff` 409; không tồn tại 404.
- [ ] Đổi Quyền của Vai trò đang gán cho tài khoản X: access token cũ của X trả 401; X đăng nhập lại có Quyền mới (ví dụ thêm `PRICING_VOUCHER_VIEW` thì `GET /admin/vouchers` 200).
- [ ] `DELETE`: Vai trò tuỳ biến chưa gán 204; Vai trò hệ thống 409; Vai trò đang gán 409; không tồn tại 404.
- [ ] `GET /admin/internal-accounts/:accountId/roles` 200; id của Khách hàng 404.
- [ ] `PUT .../roles/:roleId` 200, gọi lần hai cùng kết quả (idempotent); gán `Admin` cho tài khoản thứ hai 409; Vai trò không tồn tại 404; tài khoản bị gán phải đăng nhập lại.
- [ ] `DELETE .../roles/:roleId` 200; gỡ Vai trò tài khoản không có 404.
- [ ] Không test "Admin active duy nhất không bị gỡ Vai trò `Admin`": DB e2e dùng chung luôn có nhiều Admin (seed và fixture), không dựng được trạng thái đó ổn định. Ghi khoảng trống này vào `report.md`.

## Tiêu chí nghiệm thu

- [ ] Mọi case ở mục Phạm vi có test đạt, hoặc `it.skip` kèm ticket follow-up.
- [ ] `npm run e2e:contract-report` không còn ở bảng (a) hay (b): `AuthController_googleLogin_v1`, các operation `MeController_*` và `AdminRoleController_*`.
- [ ] Không đổi file trong `src/`; Swagger diff rỗng.
- [ ] `npm run lint`, `typecheck`, `test:e2e` đạt; CI xanh.
- [ ] `report.md` ghi kết quả, khoảng trống "Admin duy nhất" và lỗi tìm thấy.
