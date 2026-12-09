---
status: done
pr: #60
blocked-by: []
---

# Spec 01: Mô hình bốn vai trò (rename roles)

## Yêu cầu

Branch: `refactor/four-actor-roles` · Plan tổng: [PR 1](../../../archive/README.md)

### Problem Statement

Code identity được viết trước khi docs business được viết lại, nên mô hình vai trò lệch với [ADR 0005](../../../../canonical/adr/0005-four-actor-authorization-model.md) và [business/02](../../../../canonical/business/02-actors-permissions.md):

- Vai trò đang là **dữ liệu** (bảng `roles` + `user_roles`, nhiều-nhiều) với các tên `CUSTOMER`, `ORDER_STAFF`, `STORE_MANAGER`, `MASTER_ADMIN`. GLOSSARY xếp các tên này vào mục "Tránh".
- JWT mang `roles: string[]`, nên một Tài khoản có thể có nhiều vai trò. Business quy định mỗi Tài khoản có đúng một vai trò.
- `STORE_MANAGER` (tương đương Staff) được ghi catalog. Business chỉ cho Admin ghi.
- `UserStatus` = `ACTIVE/BLOCKED` và cột `authorization_version` không khớp tên trong [11-database §4.1](../../../../canonical/architecture/11-database.md) (`ACTIVE/DISABLED`, `session_version`).

Người làm task sau (cart, pricing…) và người đọc docs sẽ phải dịch qua lại giữa hai bộ từ vựng. Ngoài ra Staff đang có quyền mà business không cho.

### Solution

Mỗi Tài khoản có đúng một vai trò `CUSTOMER | STAFF | ADMIN`, lưu trong cột enum `users.role`. Một migration SQL viết tay chuyển dữ liệu cũ và giữ nguyên mọi user. Token và response trả `role` (một giá trị). Mọi route khai báo tường minh vai trò được phép, và ghi catalog chỉ dành cho `ADMIN`. Migration thu hồi mọi phiên (refresh token + `session_version`), nên mọi người dùng phải đăng nhập lại. Giá trị enum viết HOA ở mọi nơi (DB, JWT, API).

### User Stories

1. As an Admin, I want only my role to be able to create/update categories, products and variants, so that catalog changes follow business/02 §3.2.
2. As a Staff, I want to receive 403 when I call catalog write endpoints, so that I clearly know I lack the permission.
3. As a Customer, I want my login response to contain `role: "CUSTOMER"`, so that the storefront FE can decide which channel I belong to.
4. As a FE developer, I want `role` to be a single string (not an array), so that channel checks are a simple equality.
5. As a FE developer, I want `GET /auth/me` to return the same `role` field as login, so that I can restore session state on reload.
6. As an operator, I want existing dev users migrated without data loss, so that I don't have to reseed accounts.
7. As an operator, I want users holding several old roles to end up with the highest one (`ADMIN` > `STAFF` > `CUSTOMER`), so that no one silently loses access.
8. As a security-minded operator, I want tokens issued before the migration (with `roles[]`) to be rejected with 401, so that stale permissions cannot survive the role change.
9. As an Admin, I want to keep bypassing ownership checks (former `MASTER_ADMIN` behaviour), so that I can still inspect any resource.
10. As a Customer, I want ownership checks to still apply to me, so that I cannot read other customers' data.
11. As a developer, I want `@Roles()` to accept only the `Role` enum, so that typos in role names fail at compile time.
12. As a developer, I want every route to list its allowed roles explicitly (no hierarchy inference), so that reading a controller tells me exactly who can call it (ADR 0005).
13. As a developer, I want user status named `ACTIVE | DISABLED`, so that code matches 11-database and GLOSSARY.
14. As a developer, I want the session-invalidation counter named `session_version`, so that later task 02 (disable Staff) uses the documented name.
15. As a developer, I want seed data and test helpers to create users with the new roles, so that local setup and tests stay one-command.
16. As a reviewer, I want no old role names left in `src`, `test`, `prisma/seed.ts`, so that the vocabulary drift is verifiably gone.
17. As a disabled user, I want login to be refused, so that the renamed `DISABLED` status still blocks access like `BLOCKED` did.

### Implementation Decisions

- **Schema:** `users.role` enum `Role { CUSTOMER, STAFF, ADMIN }` NOT NULL, mỗi Tài khoản đúng một vai trò. Bỏ bảng `roles` và `user_roles`. Guest không có dòng trong DB.
- **Status:** `UserStatus { ACTIVE, DISABLED }`. Đổi tên cột `authorization_version` → `session_version` (giữ giá trị).
- **Migration:** SQL viết tay theo `convention/prisma-conventions.md`. Map `CUSTOMER → CUSTOMER`, `ORDER_STAFF`/`STORE_MANAGER → STAFF`, `MASTER_ADMIN → ADMIN`. `UserStatus`: `BLOCKED → DISABLED` (`ALTER TYPE ... RENAME VALUE`). User có nhiều role → lấy role cao nhất. Backfill trước, sau đó mới đặt NOT NULL và drop bảng cũ. Cuối migration: thu hồi mọi refresh token (`revoked_at = now()`) và tăng `session_version` của mọi user.
- **JWT payload:** `{ sub, role: Role, sessionVersion }`. Strategy từ chối payload thiếu `role` hoặc có `roles` (token cũ) → 401.
- **API contract:** response login và `GET /auth/me` có `role: "CUSTOMER" | "STAFF" | "ADMIN"`. Ngoài trường này, contract đăng ký/đăng nhập không đổi.
- **Authorization:** `@Roles(...roles: Role[])` + `RolesGuard` so khớp chính xác, không suy cây phân cấp. Catalog write (categories, products, variants): `@Roles('ADMIN')`. `OwnershipGuard` bypass cho `ADMIN`.
- **Seed:** bootstrap admin (env `ADMIN_BOOTSTRAP_*`) upsert theo email: đảm bảo `role = ADMIN`, không ghi đè mật khẩu nếu user đã tồn tại. Đây là Admin dev dùng xuyên suốt project.

### Testing Decisions

- Test hành vi bên ngoài qua HTTP: request vào app thật (`createTestApp` + supertest, DB thật), assert status code và body. Không assert guard nội bộ hay chi tiết Prisma.
- Seam duy nhất: **e2e HTTP**. Cập nhật `auth-login`, `auth-me`, `categories`, `products` e2e (bỏ `prisma.role.upsert`, dùng `createTestUser` với `role`).
- Ca test mới: staff → 403 trên catalog write, admin → 2xx. `role` là string trong login và me. Token ký với payload `roles[]` → 401. User `DISABLED` không đăng nhập được.
- Migration kiểm tra thủ công trên DB dev có dữ liệu cũ (ghi kết quả vào `metric.md`). Không viết test tự động cho migration.
- Prior art: `test/products.e2e-spec.ts`, `test/categories.e2e-spec.ts`, `test/support/create-test-user.ts`.

### Out of Scope

Quản lý Staff, CLI `create-admin`, audit log (task 02). Google login (US-502). Hồ sơ khách hàng. Mọi thay đổi khác về đăng ký/đăng nhập ngoài việc trả `role`.

### Further Notes

- Sau task này chưa có route nào cho `STAFF`; các route của Staff (đơn, kho…) đến ở task sau.
- Task 02 quyết định có cho phép thêm Admin qua CLI `create-admin` hay chỉ dùng Admin từ seed.

Tham chiếu: ADR 0005 · `business/02` §1, §3.2 · `11-database` §4.1 · `convention/prisma-conventions.md`.

### Acceptance criteria

- AC1: Migration chạy trên DB dev có dữ liệu cũ, đúng mapping, không mất user. User nhiều role → role cao nhất.
- AC2: Mọi route ghi catalog (POST/PATCH/DELETE trên categories, products, variants): token `STAFF` → 403, `ADMIN` → 2xx. E2e: mỗi nhóm route ít nhất một case `STAFF`.
- AC3: Login và `GET /auth/me` trả `role` là string: customer → `"CUSTOMER"`, staff → `"STAFF"`.
- AC4: Access token phát trước migration (payload `roles[]`) → 401. Refresh token phát trước migration gọi `/auth/refresh` → 401.
- AC5: `grep -rE "STORE_MANAGER|MASTER_ADMIN|ORDER_STAFF|BLOCKED|authorizationVersion" src test prisma/seed.ts` rỗng (trừ `src/generated` và migration cũ).
- AC6: `npm run lint`, `typecheck`, `test`, `test:e2e` xanh.

## Kế hoạch

### Guide 01: Hướng dẫn tự viết code (`guide.md`)

> Gợi ý hướng làm và chỗ cần sửa — **không** phải code hoàn chỉnh. Tự viết, đối chiếu với [spec](./01-rename-roles.md).

#### 1. Schema Prisma

`prisma/schema/enums.prisma`:

- Thêm `enum Role { CUSTOMER STAFF ADMIN }` — giá trị viết HOA, khớp docs, API và JWT; không cần `@map`.
- `UserStatus`: đổi `BLOCKED` → `DISABLED`, giữ `ACTIVE`.

`prisma/schema/schema.prisma`, model `User`:

- Thêm `role Role` (không default — mỗi luồng tạo user phải chỉ rõ).
- `authorizationVersion` → `sessionVersion Int @default(0) @map("session_version")`.
- Xoá relation `userRoles`; xoá model `Role`, `UserRole`.

Câu hỏi tự kiểm: có nên `@default(CUSTOMER)` không? (Gợi ý: không — tạo Staff/Admin mà quên truyền role sẽ âm thầm thành `CUSTOMER`.)

#### 2. Migration SQL

Prisma sinh SQL drop/create sẽ **mất dữ liệu**. Viết tay theo thứ tự:

1. `CREATE TYPE "Role" AS ENUM (...)`.
2. `ALTER TABLE users ADD COLUMN role "Role"` (nullable tạm).
3. `UPDATE users SET role = ...` từ `user_roles` join `roles` — dùng `CASE` + chọn role cao nhất khi user có nhiều role (AC1). Gợi ý: subquery với `max` theo thứ tự ưu tiên số.
4. User không có role nào → `CUSTOMER`.
5. `ALTER COLUMN role SET NOT NULL`.
6. Đổi `UserStatus`: `ALTER TYPE "UserStatus" RENAME VALUE 'BLOCKED' TO 'DISABLED'` (giữ `ACTIVE`).
7. `ALTER TABLE users RENAME COLUMN authorization_version TO session_version`.
8. `DROP TABLE user_roles; DROP TABLE roles;`.
9. Thu hồi phiên cũ (AC4): `UPDATE refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL;` và `UPDATE users SET session_version = session_version + 1;`.

Sau đó `npx prisma migrate diff` (schema vs migrations) phải rỗng — nếu không, schema và SQL lệch nhau.

Xem `docs/canonical/conventions/prisma-conventions.md` (migration SQL tay, safe schema change).

#### 3. Auth

- `src/auth/strategies/jwt.strategy.ts`: `JwtPayload` → `role: Role`, `sessionVersion: number`. Import type `Role` từ `#src/generated/prisma/...` (xem cách file khác import enum generated). Bỏ comment "quyết định #6 — role là data" vì đã hết đúng.
- `validate()`: token cũ không có `sessionVersion`/`role` → `UnauthorizedException` (AC4). Nghĩ: `undefined !== user.sessionVersion` có tự bắt được không?
- `src/auth/services/auth.service.ts`:
  - `register`: bỏ lookup `tx.role.findUniqueOrThrow`, gán `role: 'CUSTOMER'`, `status: 'ACTIVE'`.
  - `signAccessToken` (~dòng 460): bỏ `userRoles.map`, trả `role`.
  - Mọi `include: { userRoles: { include: { role } } }` → bỏ.
  - Kiểu `user: {... roles: string[] }` (~dòng 45) → `role: Role`.
- DTO response login/me (`src/auth/dto/login-response.dto.ts`…): `@ApiProperty({ enum: Role })`.

#### 4. Guards & decorator

- `roles.decorator.ts`: `(...roles: Role[])` — sai chính tả role giờ thành lỗi compile.
- `roles.guard.ts`: `requiredRoles.includes(user.role)`. Cập nhật comment.
- `ownership.guard.ts:23`: `user.role === 'ADMIN'`.

#### 5. Controllers

- `categories.controller.ts` (dòng ~42, 69, 82), `products.controller.ts` (~47, 74, 87, 101, 131, 146): `@Roles('ADMIN')`.
- `src/common/swagger/api-tags.ts`: kiểm tên role trong mô tả.

#### 6. Seed & test support

- `prisma/seed.ts`: bỏ upsert role; admin bootstrap tạo user `role: 'ADMIN'`. Upsert theo email: `update` chỉ set `role`, không đụng `passwordHash`.
- `test/support/create-test-user.ts`: option `role?: Role` (mặc định `CUSTOMER`), `status?: 'ACTIVE' | 'DISABLED'`. Bỏ comment "Role CUSTOMER phải tồn tại trước".
- Các e2e spec có `beforeAll` upsert role → xoá đoạn đó.

#### 7. Test cần viết / sửa

| Test                              | Case                                                              |
| --------------------------------- | ----------------------------------------------------------------- |
| `roles.guard.spec.ts`             | role khớp → true; không khớp → false; route không `@Roles` → true |
| `ownership.guard.spec.ts`         | `ADMIN` bypass; `STAFF` không bypass                              |
| `jwt.strategy.spec.ts`            | payload cũ (`roles[]`, không `sessionVersion`) → 401 (AC4)        |
| `categories.e2e` / `products.e2e` | staff → 403, admin → 2xx (AC2)                                    |
| `auth-login.e2e` / `auth-me.e2e`  | `role === 'CUSTOMER'` (AC3)                                       |

#### 8. Bẫy

- Quên `prisma generate` → typecheck báo lỗi lạ ở `src/generated`.
- E2E dùng DB thật: chạy `migrate reset` cho DB test sau khi đổi migration.
- Đừng giữ song song `roles[]` "cho tương thích" — FE chưa có, giữ chỉ thêm nợ.

### Plan 01: Mô hình bốn vai trò (`plan.md`)

Branch: `refactor/four-actor-roles` (từ `dev`). Một PR, có `!` trong tiêu đề (breaking: JWT payload + response login đổi).

#### Các bước

1. [ ] Ghi metric "trước" vào [metric.md](./01-rename-roles.md#kết-quả).
2. [ ] **Schema:** sửa `prisma/schema/enums.prisma` + `schema.prisma` (enum `Role`, `UserStatus`, cột `role`, `session_version`; bỏ model `Role`, `UserRole`).
3. [ ] **Migration:** `npx prisma migrate dev --create-only --name four_actor_roles`, rồi **viết lại SQL bằng tay** theo [guide.md §2](./01-rename-roles.md#2-migration-sql). Chạy trên DB dev có dữ liệu cũ để kiểm AC1.
4. [ ] `npx prisma generate`; để `typecheck` chỉ ra mọi chỗ gãy.
5. [ ] **Auth core:** `JwtPayload`, `signAccessToken`, `JwtStrategy.validate`, `register` (gán `role: 'CUSTOMER'`), response DTO login/me.
6. [ ] **Guards:** `Roles` decorator nhận `Role`; `RolesGuard` so `user.role`; `OwnershipGuard` bypass `ADMIN`.
7. [ ] **Controllers:** categories/products write → `@Roles('ADMIN')`. Kiểm `api-tags.ts`.
8. [ ] **Seed + test helper:** `prisma/seed.ts`, `test/support/create-test-user.ts` (thêm option `role`).
9. [ ] **Tests:** sửa unit (`roles.guard`, `ownership.guard`, `jwt.strategy`, `auth.service`) + e2e; thêm case AC2, AC3, AC4.
10. [ ] Chạy AC5 grep; `lint`, `typecheck`, `test`, `test:e2e`.
11. [ ] Swagger: kiểm response login/me hiện `role` enum; `npm run postman:sync`.
12. [ ] Ghi metric "sau"; `/code-review`; `/ship`.
13. [ ] Sau merge: viết [report.md](./01-rename-roles.md#kết-quả), đặt `status: done`, `pr: #NN` trong spec, cập nhật [bảng tổng](../../README.md).

#### Rủi ro

- Migration đổi kiểu dữ liệu → phải hand-write, có `BEGIN/COMMIT` ngầm của Prisma; thử trên bản sao DB trước.
- Bỏ bảng `roles` là **khó đảo ngược** nhưng đã được ADR 0005 quyết; không cần ADR mới.

## Kết quả

### Report 01 (`report.md`)

> PR #60 đã hợp nhất; báo cáo nghiệm thu riêng cho task 01 chưa được hoàn thiện.

- **PR:** #60
- **Ngày merge:**

#### Đã làm

#### Lệch so với spec (và vì sao)

#### Acceptance criteria

Bằng chứng theo từng tiêu chí chưa được ghi trong báo cáo này.

| AC  | Kết quả | Bằng chứng (test) |
| --- | ------- | ----------------- |
| AC1 |         |                   |
| AC2 |         |                   |
| AC3 |         |                   |
| AC4 |         |                   |
| AC5 |         |                   |
| AC6 |         |                   |

#### Bài học / việc phát sinh cho task sau

### Metric 01 (`metric.md`)

Điền cột "Trước" ở bước 1 của [plan](./01-rename-roles.md#kế-hoạch), cột "Sau" trước khi mở PR.

| Chỉ số                          | Cách đo                                                                                | Trước | Sau |
| ------------------------------- | -------------------------------------------------------------------------------------- | ----- | --- |
| Unit test (pass/total)          | `npm run test`                                                                         |       |     |
| E2E test (pass/total)           | `npm run test:e2e`                                                                     |       |     |
| Coverage `src/auth` (lines %)   | `npm run test:cov`                                                                     |       |     |
| Chỗ dùng tên role cũ            | `grep -rE "STORE_MANAGER\|MASTER_ADMIN\|ORDER_STAFF" src test prisma/seed.ts \| wc -l` |       | 0   |
| Bảng liên quan role             | đếm model `Role`, `UserRole`                                                           | 2     | 0   |
| Route catalog write cho `STAFF` | đếm `@Roles` có staff trên catalog                                                     |       | 0   |
| Thời gian làm (giờ)             | tự ghi                                                                                 | —     |     |
