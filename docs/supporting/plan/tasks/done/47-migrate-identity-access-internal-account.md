---
status: done
pr: #160
blocked-by:
  - 40-lint-boundary-generator
---

# Chuyển identity/access và identity/internal-account sang kiến trúc chung

## Yêu cầu

**Blocked by:** 40-lint-boundary-generator

**What to build:** Chuyển identity/access và identity/internal-account sang kiến trúc chung: đưa module về bộ khung chung theo ADR 0015, giữ nguyên hành vi.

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

1. **access:** chuyển `identity/access.service.ts` (367 dòng, 21 lệnh Prisma) vào `identity/access/application/`, tách để ≤ 200; port `access/application/ports/role.repository.ts` (`roles`, `role_permissions`, `user_roles`), adapter `access/infrastructure/prisma-role.repository.ts`; controller/dto vào `access/admin/`. Audit qua port Audit dùng chung.
2. **internal-account:** chuyển `identity/internal-account.service.ts` (211 dòng) vào `identity/internal-account/application/`, tách để ≤ 200; port `staff-account.repository.ts`, adapter tương ứng; controller/dto vào `internal-account/admin/`. Mail và Audit qua port dùng chung. Chuyển `internal-account/services/admin/internal-account.service.spec.ts` về cạnh service mới.
3. `IdentityModule` giữ export `AccessService`, `InternalAccountService`, `PassportModule` (quyết định 04 map `feature-module-boundaries`), trỏ tới đường dẫn mới.
4. Đổi exception trong domain/application sang lỗi chung, giữ message. Thêm `identity` vào danh sách đã chuyển đổi **chỉ sau task 48** (auth chưa chuyển); trong task này chỉ thêm feature `access`, `internal-account` nếu script hỗ trợ theo feature, nếu không thì ghi vào `report.md`.
5. Cập nhật `docs/canonical/architecture/modules/identity.md`.

### Tiêu chí nghiệm thu chung

- [ ] `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` đều đạt.
- [ ] Swagger không đổi: `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không có khác biệt.
- [ ] Trong `src/modules/identity/access/` và `src/modules/identity/internal-account/`: chỉ file trong `infrastructure/` import `PrismaService`, `#src/generated/**` hay `@nestjs-cls/**`. Kiểm bằng `grep -rnE "PrismaService|#src/generated|@nestjs-cls" <thư mục module> | grep -v /infrastructure/` → rỗng.
- [ ] `domain/` và `application/` không import HTTP exception của `@nestjs/common`; chỉ ném lỗi từ `src/common/errors/`.
- [ ] Module được thêm vào danh sách module đã chuyển đổi của `scripts/generate-oxlint-boundaries.ts` (chạy lại script, `oxlint.json` cập nhật) và vào mục **Migrated modules** của `.claude/rules/module-architecture.md` (`identity/access, identity/internal-account`); chạy `npm run agents:check` đạt.
- [ ] Tài liệu mô tả cây/đường dẫn được cập nhật trong cùng PR (`docs/canonical/architecture/02-modules.md` §4, `docs/canonical/architecture/modules/*.md` liên quan, `src/**/README.md`); `grep` các đường dẫn cũ trong `docs/` và `src/**/README.md` → rỗng.
- [ ] File vừa tách khỏi danh sách tạm `max-lines` (nếu có) được xoá khỏi danh sách đó.
- [ ] `report.md` ghi: số file trước/sau, các khác biệt so với spec, bug phát hiện nhưng không sửa.

## Kết quả

### Report: task 47, chuyển identity/access và identity/internal-account sang kiến trúc chung (`report.md`)

#### Số file trước và sau

| Feature                     | Trước | Sau |
| --------------------------- | ----- | --- |
| `identity/access`           | 7     | 14  |
| `identity/internal-account` | 7     | 14  |

`access.service.ts` (367 dòng) và `internal-account.service.ts` (211 dòng) được tách thành `domain/`, `application/` (service + `ports/`), `infrastructure/` (adapter Prisma) và `admin/` (controller, DTO, mapper). File lớn nhất: adapter Prisma của role 157 dòng, `access.service.ts` và `internal-account.service.ts` mỗi file 152 dòng. `access.service.ts` ra khỏi `MAX_LINES_TEMPORARY_EXEMPT`.

#### Khác biệt và diễn giải so với spec

1. **Port `PasswordHasher` mới:** luật lint 6 cấm `internal-account` import `auth/.../password.service`, và luật này vẫn áp sau task 48 (file đó sẽ nằm ở `auth/application/password.service.ts`, không phải lớp công khai của feature). Thêm port `PasswordHasher` với adapter `Argon2PasswordHasher` gọi `argon2.hash` với tham số mặc định, nên `verify` của auth vẫn đọc được hash. Hai dòng băm bị lặp lại; nên gộp ở task 48 hoặc 49.
2. **`AccessService` tách đôi:** `AccessService` giữ CRUD role, quyền và `assertNotAdminHolder`; `AccountRoleService` mới nhận phần gán/gỡ/tra role của tài khoản, để mỗi file ≤ 200 dòng. `IdentityModule` vẫn export `AccessService`, `InternalAccountService`, `PassportModule`.
3. **`ADMIN_ROLE_NAME`** chuyển vào `access/domain/role-rules.ts`. `auth/services/shared/access-claims.service.ts` chỉ đổi import; đây là chỗ duy nhất trong auth bị sửa.
4. **DTO dùng chung:** `RoleSummaryResponseDto` chuyển vào `access/presentation/role-summary-response.dto.ts`. `StaffResponseDto.status` dùng const domain `AccountStatus` (cùng giá trị, `enumName: 'UserStatus'`), nên `openapi.json` không đổi. Cả hai thay đổi cần cho luật 4 và luật 6.
5. **Lỗi trong CLI:** service ném `ConflictError` thay cho `ConflictException`. `src/cli/create-admin.command.ts` và spec của nó đổi sang bắt `ConflictError`, vì CLI không đi qua `AllExceptionsFilter`. `test/system/cli-create-admin.e2e-spec.ts` chỉ đổi đường dẫn import.
6. **Điểm nhỏ:** service trả model domain, controller gọi mapper trong `admin/mappers/`. Row lock chuyển vào adapter dưới dạng `{ lockForUpdate: true }`, giữ nguyên thứ tự khoá. `endSessions` (đụng `users`/`refresh_tokens`) nằm trong `RoleRepository`.
7. **Lint theo feature:** `MIGRATED_MODULES` thêm `identity/access` và `identity/internal-account`; generator xử lý được feature `auth` chưa chuyển. `identity` sẽ thay hai mục này ở task 48.
8. **Test:** `internal-account.service.spec.ts` chuyển cạnh service mới, dùng repository giả và `TransactionRunner` giả; giữ toàn bộ test. Test "racing P2002" nay chỉ kiểm `ConflictError` từ adapter được chuyển tiếp; việc đổi P2002 thật nằm trong `PrismaStaffAccountRepository` và chưa có test.

#### Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (0 lỗi), `npm run lint:boundaries:check`, `npm run agents:check`: đạt.
- `npm test`: 54 file, 442 test đạt; không thêm, không xoá test.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls"` trong `identity/access` và `identity/internal-account` ngoài `/infrastructure/`: rỗng.
- `npm run test:e2e` chỉ chạy trên CI (DB cục bộ là DB dev).

#### Bug phát hiện, không sửa

- `findAccountRoles` đọc hai lần ngoài transaction.
- `endSessions` thu hồi `refresh_tokens`, bảng thuộc auth.
- Chưa có test cho `AccessService`, `AccountRoleService` và hai adapter mới.

#### Kết quả review (mức high) và xử lý

- Đã sửa: adapter `PrismaRoleRepository` và `PrismaStaffAccountRepository` dịch P2002 qua `violatedUniqueIndex` (`roles_name_key`, `users_email_key`), vì qua driver adapter P2002 không có `meta.target`; trước đó race trùng tên role/email không ra đúng lỗi 409 và CLI không bắt được `ConflictError`. Kiểm đúng: `PasswordHasher` dùng `argon2.hash` mặc định, trùng `PasswordService`; không có import nào trong `application/**` từ `admin/**` hay `storefront/**`.
- Không sửa (ghi nhận): chưa có unit test cho `AccessService`, `AccountRoleService` và hai adapter (chờ giai đoạn test); `Argon2PasswordHasher` lặp một dòng băm của `PasswordService` (gộp ở task 48/49); `endSessions` ghi bảng của auth (chuyển qua port của auth ở task 48); `findAccountRoles` đọc hai lần ngoài transaction (hành vi cũ); tên role 'Admin'/'Staff' còn là chuỗi trong adapter internal-account; `AccountRoles` trả thẳng từ controller không qua mapper (hình dạng domain khớp DTO, `openapi.json` không đổi).
