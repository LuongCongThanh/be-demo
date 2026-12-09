---
status: done
pr: #65
blocked-by: [06-catalog-module]
---

# Spec 07: Gộp `auth` + `staff` thành module identity

## Yêu cầu

Branch: `chore/identity-module`

### Problem Statement

Task 06 chốt layout chung cho mọi module (`coding-style §2.2`): gốc chỉ có `<module>.module.ts`, controller nằm dưới `controllers/{storefront,back-office}/`. `auth/` và `staff/` vẫn nằm phẳng dưới `src/`, nên repo đang có hai kiểu bố cục.

Tài khoản nội bộ là khái niệm của `identity` (02-modules), nhưng `InternalAccountService` nằm trong `auth/services/`, còn phần quản lý Staff lại ở `staff/`. Cả `staff/` lẫn `cli/` đều gọi thẳng vào bên trong `auth/`. Ranh giới giữa `auth` và `staff` không thật: bỏ nó đi cũng không làm code phức tạp thêm (không qua deletion test).

### Solution

Tạo một `IdentityModule` ở `src/modules/identity/`, theo đúng khuôn catalog. Thay đổi này **thuần di chuyển**: không đổi logic, route, Swagger tag hay response. Guard và decorator phân quyền dùng chung **giữ nguyên ở `src/auth/`** để đề xuất #3 (`@Authorize`) chuyển sau. Như vậy mỗi file chỉ phải di chuyển một lần.

### User Stories

1. As a developer working on Tài khoản, I want registration, sessions, password reset, profile and Staff management in one module, so that every lifecycle rule (E5, US-1001, ADR 0005) is in one place.
2. As a developer reading `staff`, I want `InternalAccountService` next to `StaffService`, so that I don't reach into another module's internals.
3. As a CLI maintainer, I want `create-admin` to depend on `IdentityModule`'s exported `InternalAccountService`, so that the CLI uses the module interface, not a file path inside `auth/`.
4. As a developer starting the next module, I want `auth`/`staff` to follow the same layout as catalog, so that the repo has one layout.
5. As a reviewer, I want this PR to be a pure move with unchanged tests and API, so that I can approve it without re-reviewing business logic.
6. As a FE developer, I want routes, Swagger and responses unchanged, so that nothing breaks on my side.
7. As the developer doing #3 later, I want the shared guards/decorators untouched, so that #3 moves them exactly once.

### Implementation Decisions

1. Một Nest module `IdentityModule` thay cho `AuthModule` và `StaffModule`.
2. Layout giống catalog: `controllers/storefront/` (auth, me), `controllers/back-office/` (`staff.controller` đổi tên thành `admin-staff.controller`, class `AdminStaffController`), `services/<nhóm>/`, `dto/<nhóm>/`, `strategies/`, `guards/` (chỉ guard riêng của identity).
3. Service giữ nguyên cách chia hiện có. `auth.service.ts` **chưa tách** (để task 08). `services/internal-account/` chứa cả `InternalAccountService` và `StaffService`, hai service riêng, không gộp.
4. `IdentityModule` chỉ export `PassportModule` và `InternalAccountService`.
5. **Giữ ở `src/auth/`** (để #3 xử lý): `jwt-auth.guard`, `roles.guard`, `ownership.guard`, `roles.decorator`, `current-user.decorator`, `owned-resource.decorator`, `is-strong-password.decorator`.
6. **Chuyển vào identity**: `email-throttler.guard` (chỉ auth controller dùng) và `jwt.strategy`.
7. `app.module.ts`, catalog và CLI đổi `AuthModule`/`StaffModule` thành `IdentityModule`. Mọi import từ ngoài vào ruột `auth/services` (22 import trong 18 file: CLI `create-admin.command(.spec)`, `staff.service(.spec)` và 14 e2e) đổi đường dẫn, không đổi gì khác.
8. File dùng chung ở lại `src/auth/` (`roles.guard`, `ownership.guard`, `current-user.decorator`) chỉ đổi **một dòng import** `JwtPayload` sang `jwt.strategy` mới; logic không đụng.
9. Không thêm mục "identity" vào `GLOSSARY.md`; đây là tên module, không phải khái niệm nghiệp vụ.

### Testing Decisions

- Không thêm hay sửa assertion. Unit spec di chuyển cùng file nguồn. Unit spec ngoài module (`create-admin.command.spec`) và e2e chỉ đổi đường dẫn import (`email-throttler.guard`, `password.service`, `token.service`, `auth.service`, `internal-account.service`).
- Bằng chứng không đổi hành vi: số file test và số test trước bằng sau; Swagger JSON đã sắp xếp khoá trước bằng sau.

### Acceptance Criteria

- [ ] AC1: `src/staff/` không còn tồn tại. `src/auth/` chỉ còn các file ở Quyết định 5 và spec của chúng.
- [ ] AC2: `app.module.ts` import `IdentityModule` và không còn `AuthModule`/`StaffModule`. `IdentityModule` chỉ export `PassportModule` và `InternalAccountService`.
- [ ] AC3: `grep -rnE "#src/(staff/|auth/(services|dto|strategies|auth\.|me\.|guards/email))" src test --include=*.ts` cho kết quả rỗng, kể cả chuỗi trong `vi.mock`.
- [ ] AC4: `npm run lint`, `typecheck`, `test`, `test:e2e` xanh và **không sửa assertion nào**. Số file test và số test bằng trước.
- [ ] AC5: diff giữa `jq -S` của Swagger trước và sau chỉ khác `operationId` của các endpoint Staff (`StaffController_*` → `AdminStaffController_*`, vì Nest sinh `operationId` từ tên class); path, schema, response giống hệt.
- [ ] AC6: mục "Hiện tại" trong `02-modules §4` được cập nhật, có `modules/identity/` và không còn `auth/ staff/`.

### Out of scope

Tách `auth.service.ts` theo use case (task 08), `@Authorize` và việc chuyển guard (#3), `infrastructure/` cho `mail`/`audit` (#4).

## Kế hoạch

### Guide 07: Gộp `auth` + `staff` thành module identity (`guide.md`)

#### Layout đích

```text
src/modules/identity/
├── identity.module.ts            # exports: PassportModule, InternalAccountService
├── controllers/
│   ├── storefront/               # auth.controller, me.controller
│   └── back-office/              # admin-staff.controller
├── services/
│   ├── auth/                     # auth (tách ở task 08), password, token
│   └── internal-account/         # internal-account, staff
├── dto/{auth,staff}/
├── strategies/                   # jwt.strategy
└── guards/                       # email-throttler (riêng identity)

src/auth/                         # TẠM: chỉ guard/decorator dùng chung, #3 sẽ chuyển đi
├── guards/{jwt-auth,roles,ownership}.guard.ts
└── decorators/{roles,current-user,owned-resource,is-strong-password}.decorator.ts
```

#### Vì sao guard ở lại `src/auth/`

Catalog và mọi controller back-office đều import các guard này. #3 sẽ thay chúng bằng `@Authorize` ở `common/auth/`. Nếu chuyển chúng vào identity bây giờ, mỗi file sẽ phải đổi import hai lần.

#### Cách di chuyển an toàn

1. Chụp trạng thái "trước" (xem plan bước 1).
2. Chỉ dùng `git mv`, để `git diff -M` hiện `R`.
3. Dùng sed trên chuỗi `#src/auth/services/`, `#src/auth/dto/`, `#src/auth/strategies/`, `#src/auth/guards/email-throttler`, `#src/auth/(auth|me).controller`, `#src/staff/`. **Đừng** sed `#src/auth/guards/` hay `#src/auth/decorators/` hàng loạt.
4. Chạy grep AC3, phải rỗng.
5. Chạy `lint`, `typecheck`, `test`, `test:e2e`; số test phải bằng trước.
6. `diff <(jq -S . before.json) <(jq -S . after.json)` phải rỗng.

#### Bẫy

- Không tạo barrel `index.ts` (coding-style §3).
- `test/support/create-test-app.ts` import `email-throttler.guard`; quên file này thì e2e không boot được.
- `roles.guard`, `ownership.guard`, `current-user.decorator` ở lại `src/auth/` nhưng import `JwtPayload` từ `jwt.strategy`: sửa riêng 3 dòng này.
- Export `PassportModule`; nếu thiếu, `JwtAuthGuard` trong catalog sẽ không resolve được strategy.

### Plan 07: Gộp `auth` + `staff` thành module identity (`plan.md`)

Branch: `chore/identity-module`, tạo từ `dev` sau khi PR 06 merge. Nếu 06 chưa merge thì tạo từ `chore/catalog-module` rồi rebase sau. Một PR, commit `refactor: merge auth and staff into IdentityModule`.

Hướng dẫn: [guide.md](./07-identity-module.md#kế-hoạch). Kết quả: [report.md](./07-identity-module.md#kết-quả).

#### Bảng di chuyển file

Mọi `x.spec.ts` đi cùng `x.ts`.

| Hiện tại                                                               | Đích (`src/modules/identity/…`)                     |
| ---------------------------------------------------------------------- | --------------------------------------------------- |
| `auth/auth.module.ts`, `staff/staff.module.ts`                         | **xoá**, thay bằng `identity.module.ts` (mới)       |
| `auth/auth.controller.ts`, `auth/me.controller.ts`                     | `controllers/storefront/`                           |
| `staff/staff.controller.ts`                                            | `controllers/back-office/admin-staff.controller.ts` |
| `auth/services/{auth,password,token}.service.ts`                       | `services/auth/`                                    |
| `auth/services/internal-account.service.ts`                            | `services/internal-account/`                        |
| `staff/staff.service.ts`                                               | `services/internal-account/staff.service.ts`        |
| `auth/dto/*`                                                           | `dto/auth/`                                         |
| `staff/dto/*`                                                          | `dto/staff/`                                        |
| `auth/strategies/jwt.strategy.ts`                                      | `strategies/`                                       |
| `auth/guards/email-throttler.guard.ts`                                 | `guards/`                                           |
| `auth/guards/{jwt-auth,roles,ownership}.guard.ts`, `auth/decorators/*` | **giữ nguyên** (#3)                                 |

`identity.module.ts` gộp `imports`/`providers` của 2 module cũ, giữ thứ tự controller `AuthController, MeController, AdminStaffController`, và `exports: [PassportModule, InternalAccountService]`.

#### Các bước

1. [ ] Trên `dev`, ghi metric "trước" vào [metric.md](./07-identity-module.md#kết-quả): số `*.spec.ts`, số unit test, số e2e test, Swagger `docs-json` (lưu vào scratchpad).
2. [ ] `git mv` theo bảng. Đổi tên class `StaffController` thành `AdminStaffController`.
3. [ ] Sửa import `#src/auth/...` và `#src/staff/...` trong `src/`, `test/`, kể cả `vi.mock(...)`: 22 import vào `auth/services` (18 file, gồm `cli/create-admin.command(.spec)`, `staff.service(.spec)`, 14 e2e) + import `JwtPayload` trong `roles.guard`, `ownership.guard`, `current-user.decorator`.
4. [ ] Tạo `identity.module.ts`. Trong `app.module.ts`, `catalog.module.ts`, `cli.module.ts`: đổi `AuthModule`/`StaffModule` thành `IdentityModule`.
5. [ ] Chạy grep AC3; chạy `lint`, `typecheck`, `test`, `test:e2e`; so với metric "trước".
6. [ ] Lấy Swagger "sau" và chạy `jq -S` diff; chỉ được khác `operationId` `StaffController_*` → `AdminStaffController_*`.
7. [ ] Cập nhật mục "Hiện tại" trong `02-modules §4`.
8. [ ] Ghi metric "sau" (kể cả token: `npm run tokens -- <sessionId> --md`), chạy `/code-review`, rồi `/ship`.
9. [ ] Sau khi merge: viết `report.md`, đặt `status: done`, ghi `pr: #NN`; mở khoá task 08.

#### Rủi ro

- **Thứ tự route** đổi khi gộp module: e2e và Swagger diff sẽ bắt.
- **`vi.mock` sai đường dẫn** chỉ lỗi khi chạy test: bước 3 + AC3.
- **DI**: catalog cần `PassportModule` từ `IdentityModule` để `JwtAuthGuard` chạy. Thiếu export thì e2e 401/500.
- **Đổi tên class controller** đổi `operationId` của Swagger (Nest sinh `<Class>_<method>`, `setup-swagger.ts` không đặt `operationIdFactory`). Đây là thay đổi được chấp nhận (AC5); báo FE nếu client sinh code theo `operationId`.

## Kết quả

### Report 07: Gộp `auth` + `staff` thành module identity (`report.md`)

PR #65 đã hợp nhất. Báo cáo triển khai chi tiết chưa được cập nhật; không dùng nội dung mẫu bên dưới làm bằng chứng nghiệm thu.

#### Đã làm

#### Kết quả

Chi tiết: [metric.md](./07-identity-module.md#kết-quả).

#### Quyết định lệch kế hoạch

#### Bài học

### Metric 07: Gộp `auth` + `staff` thành module identity (`metric.md`)

"Trước" = `dev` sau khi merge 06. "Sau" = HEAD của `chore/identity-module`. Điền khi thực hiện.

#### Hành vi (bằng chứng thuần di chuyển)

| Chỉ số                                        | Trước        | Sau |
| --------------------------------------------- | ------------ | --- |
| Folder identity dưới `src/`                   | 2            |     |
| Nest module (`AuthModule`, `StaffModule`)     | 2            |     |
| Import vào bên trong `auth/services` từ ngoài | 22 (18 file) |     |
| Số file `*.spec.ts` trong `src/`              |              |     |
| Unit test pass                                |              |     |
| E2E test pass                                 |              |     |
| Swagger path                                  |              |     |
| Swagger diff (`jq -S`)                        | —            |     |
| Grep AC3                                      | —            |     |
| `lint` / `typecheck`                          | —            |     |

#### Code

| Chỉ số                        | Giá trị |
| ----------------------------- | ------- |
| File đổi (`git diff --stat`)  |         |
| R / M / A / D (`git diff -M`) |         |
| Logic / assertion bị sửa      | 0       |

#### Token (đo thật)

Đo bằng `npm run tokens -- <sessionId> [--since <ISO>] --md`; script đọc `usage` từ transcript Claude Code, gồm cả subagent. Output token được chia theo file mà message đó ghi: `code` = `src/` (không tính spec), `test` = spec/`test/`, `docs` = `.md`/`docs/`, `other` = script/config. Message không ghi file nào thì tính vào `explore/chat`.

##### Phiên grill + viết docs 07/08 (`9ceecdea`, đến commit `f2a56de`)

`npm run tokens -- 9ceecdea --until 2026-11-06T17:28:18 --md` (mốc UTC = lúc commit docs). Phiên này viết docs cho cả 07 và 08; dòng `other` là token viết chính `scripts/token-usage.ts`. Số đã đo lại sau khi script giữ `usage` của dòng cuối mỗi message.

| Loại         | Messages | Input | Cache write | Cache read | Output |
| ------------ | -------- | ----- | ----------- | ---------- | ------ |
| code         | 0        | 0     | 0           | 0          | 0      |
| test         | 0        | 0     | 0           | 0          | 0      |
| docs         | 3        | 6     | 7,889       | 262,415    | 12,300 |
| other        | 2        | 4     | 3,571       | 201,166    | 4,119  |
| explore/chat | 24       | 58    | 77,786      | 1,949,861  | 11,314 |
| TOTAL        | 29       | 68    | 89,246      | 2,413,442  | 27,733 |

##### Phiên review + sửa trước PR

`npm run tokens -- 9ceecdea --since 2026-11-06T17:28:18 --md`, gồm 2 reviewer (sub-agent) và phần sửa docs/script.

| Loại         | Messages | Input | Cache write | Cache read | Output |
| ------------ | -------- | ----- | ----------- | ---------- | ------ |
| explore/chat | 27       | 64    | 151,366     | 2,584,173  | 22,302 |
| TOTAL        | 27       | 64    | 151,366     | 2,584,173  | 22,302 |

Giới hạn: phần sửa ở phiên này làm bằng lệnh Bash (python/sed), không qua Write/Edit, nên script không biết file nào được ghi và xếp cả vào `explore/chat`. Muốn số chia đúng loại thì sửa file bằng Write/Edit.

##### Phiên implement

Điền bảng từ `npm run tokens -- <sessionId> --md` sau khi xong.
