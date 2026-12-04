# Report: 62 e2e cho phần Định danh còn thiếu

Theo quy ước của ticket 58. Stub Google: `test/support/fake-google-identity-verifier.ts` (map `idToken` → `GoogleIdentity`, token lạ `null`, ghi lại `clientId`), option `googleIdentityVerifier` trong `createTestApp` (`overrideProvider(GoogleIdentityVerifier)`), `vitest.config.e2e.ts` đặt `GOOGLE_CLIENT_ID: 'e2e-google-client-id'`; `ConfigService` đọc được giá trị này, không phải sửa `src/`.

`TestAccounts.cleanup()` (builder của ticket 58) nay xoá `audit_logs` của tài khoản test trước khi xoá tài khoản: thao tác Vai trò ghi audit với actor là Admin test, khoá ngoại làm việc dọn dẹp thất bại.

| File                                            | Test | Kết quả                 |
| ----------------------------------------------- | ---- | ----------------------- |
| `test/storefront/auth/auth-google.e2e-spec.ts`  | 6    | đạt                     |
| `test/storefront/auth/me-profile.e2e-spec.ts`   | 4    | đạt                     |
| `test/storefront/auth/me-addresses.e2e-spec.ts` | 7    | 6 đạt, 1 skip (task 74) |
| `test/admin/identity/admin-roles.e2e-spec.ts`   | 10   | đạt                     |

## Case

- **Google:** danh tính mới → 200, `CUSTOMER`, cookie `refresh_token`, `google_subject` và `email_verified_at` trong DB; đăng nhập lại cùng tài khoản, không trùng. Tài khoản mật khẩu đã xác thực cùng email được liên kết, đăng nhập mật khẩu vẫn chạy. Tài khoản đã liên kết subject khác 401. `emailVerified: false` 401, token lạ 401, thiếu/rỗng `idToken` 400. Email Staff, Admin, Khách hàng `DISABLED`, tài khoản local chưa xác thực: 401 và không liên kết. Stub nhận đúng `clientId`; access token dùng được với `GET /me`. Tài khoản bị khoá (`lockedUntil`) để cho ticket 54.
- **`PATCH /me`:** đổi `fullName`, `phone`, `interfaceLocale`, `emailLocale`, `GET /me` phản ánh; gửi một trường giữ các trường khác. 400: phone sai mẫu, locale `fr` (hai trường), `fullName` 256 ký tự, `email`, trường lạ; hồ sơ không đổi. 401; Staff và Admin 403.
- **`/me/addresses`:** `POST` 201, `GET` chỉ của mình. `isDefault` khi tạo và khi sửa để lại đúng một địa chỉ mặc định. `PATCH` đủ trường 200; `PATCH`/`DELETE` địa chỉ người khác 404. `DELETE` 204, lần hai 404. 400: thiếu `provinceCode`, phone sai mẫu, `addressLine` 501 ký tự, `provinceCode` 21 ký tự. 401; Staff 403.
- **Vai trò:** 401 và Staff 403 cho 9 route; `ADMINISTRATION_ROLE_VIEW` đọc được, 403 khi tạo; `ADMINISTRATION_INTERNAL_ACCOUNT_VIEW` đọc Vai trò của tài khoản, 403 khi gán. `GET /admin/permissions` đúng toàn bộ enum `Permission`. `POST` 201; trùng tên (khác hoa thường) 409; Quyền lạ 400; danh sách có Vai trò mới; `GET /:id` 200, lạ 404, sai định dạng 400. `PATCH` mô tả và Quyền 200; tên đã dùng 409; Vai trò `Admin` 409; đổi tên `Staff` 409; lạ 404. Đổi Quyền của Vai trò đang gán: access token cũ 401, đăng nhập lại có Quyền mới (`GET /admin/vouchers` 403 → 200). `DELETE` chưa gán 204, hệ thống 409, đang gán 409, lạ 404. Vai trò của tài khoản 200, id Khách hàng 404. `PUT` gán 200 và lặp lại cùng kết quả, tài khoản bị gán mất phiên (401); gán `Admin` cho tài khoản thứ hai 409; Vai trò lạ 404. `DELETE` gỡ 200; gỡ Vai trò không giữ 404.

## Khoảng trống

"Admin active duy nhất không bị gỡ Vai trò `Admin`" (`SOLE_ADMIN_KEEPS_ROLE`) không test: DB e2e dùng chung luôn có nhiều Admin (seed và fixture), không dựng được trạng thái một Admin ổn định. Quy tắc hiện chưa có test nào (kể cả unit test của `account-role.service.ts`); nên thêm unit test cho nhánh này ở một ticket sau.

## Lỗi tìm thấy

| Task                                           | Route và input                            | Thực tế | Đúng         |
| ---------------------------------------------- | ----------------------------------------- | ------- | ------------ |
| [74](../../todo/74-me-address-id-uuid/spec.md) | `PATCH`/`DELETE /me/addresses/not-a-uuid` | 500     | 404 hoặc 400 |

## Kiểm tra

- `npm run test:e2e`: 282 đạt, 7 skip (6 có sẵn kèm task follow-up, 1 của ticket này kèm task 74).
- `npm run e2e:contract-report`: `AuthController_googleLogin_v1`, mọi `MeController_*`, mọi `AdminRoleController_*` không còn ở bảng (a) hay (b); 96/102 operation có happy path (trước: 81).
- `npm run lint`, `typecheck` đạt; không đổi file trong `src/`.
