# Report: task 47, chuyển identity/access và identity/internal-account sang kiến trúc chung

## Số file trước và sau

| Feature                     | Trước | Sau |
| --------------------------- | ----- | --- |
| `identity/access`           | 7     | 14  |
| `identity/internal-account` | 7     | 14  |

`access.service.ts` (367 dòng) và `internal-account.service.ts` (211 dòng) được tách thành `domain/`, `application/` (service + `ports/`), `infrastructure/` (adapter Prisma) và `admin/` (controller, DTO, mapper). File lớn nhất: adapter Prisma của role 157 dòng, `access.service.ts` và `internal-account.service.ts` mỗi file 152 dòng. `access.service.ts` ra khỏi `MAX_LINES_TEMPORARY_EXEMPT`.

## Khác biệt và diễn giải so với spec

1. **Port `PasswordHasher` mới:** luật lint 6 cấm `internal-account` import `auth/.../password.service`, và luật này vẫn áp sau task 48 (file đó sẽ nằm ở `auth/application/password.service.ts`, không phải lớp công khai của feature). Thêm port `PasswordHasher` với adapter `Argon2PasswordHasher` gọi `argon2.hash` với tham số mặc định, nên `verify` của auth vẫn đọc được hash. Hai dòng băm bị lặp lại; nên gộp ở task 48 hoặc 49.
2. **`AccessService` tách đôi:** `AccessService` giữ CRUD role, quyền và `assertNotAdminHolder`; `AccountRoleService` mới nhận phần gán/gỡ/tra role của tài khoản, để mỗi file ≤ 200 dòng. `IdentityModule` vẫn export `AccessService`, `InternalAccountService`, `PassportModule`.
3. **`ADMIN_ROLE_NAME`** chuyển vào `access/domain/role-rules.ts`. `auth/services/shared/access-claims.service.ts` chỉ đổi import; đây là chỗ duy nhất trong auth bị sửa.
4. **DTO dùng chung:** `RoleSummaryResponseDto` chuyển vào `access/presentation/role-summary-response.dto.ts`. `StaffResponseDto.status` dùng const domain `AccountStatus` (cùng giá trị, `enumName: 'UserStatus'`), nên `openapi.json` không đổi. Cả hai thay đổi cần cho luật 4 và luật 6.
5. **Lỗi trong CLI:** service ném `ConflictError` thay cho `ConflictException`. `src/cli/create-admin.command.ts` và spec của nó đổi sang bắt `ConflictError`, vì CLI không đi qua `AllExceptionsFilter`. `test/system/cli-create-admin.e2e-spec.ts` chỉ đổi đường dẫn import.
6. **Điểm nhỏ:** service trả model domain, controller gọi mapper trong `admin/mappers/`. Row lock chuyển vào adapter dưới dạng `{ lockForUpdate: true }`, giữ nguyên thứ tự khoá. `endSessions` (đụng `users`/`refresh_tokens`) nằm trong `RoleRepository`.
7. **Lint theo feature:** `MIGRATED_MODULES` thêm `identity/access` và `identity/internal-account`; generator xử lý được feature `auth` chưa chuyển. `identity` sẽ thay hai mục này ở task 48.
8. **Test:** `internal-account.service.spec.ts` chuyển cạnh service mới, dùng repository giả và `TransactionRunner` giả; giữ toàn bộ test. Test "racing P2002" nay chỉ kiểm `ConflictError` từ adapter được chuyển tiếp; việc đổi P2002 thật nằm trong `PrismaStaffAccountRepository` và chưa có test.

## Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (0 lỗi), `npm run lint:boundaries:check`, `npm run agents:check`: đạt.
- `npm test`: 54 file, 442 test đạt; không thêm, không xoá test.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls"` trong `identity/access` và `identity/internal-account` ngoài `/infrastructure/`: rỗng.
- `npm run test:e2e` chỉ chạy trên CI (DB cục bộ là DB dev).

## Bug phát hiện, không sửa

- `findAccountRoles` đọc hai lần ngoài transaction.
- `endSessions` thu hồi `refresh_tokens`, bảng thuộc auth.
- Chưa có test cho `AccessService`, `AccountRoleService` và hai adapter mới.
