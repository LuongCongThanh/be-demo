---
status: done
pr: #83
blocked-by: [16-permissions-guard]
labels: [ready-for-agent]
---

# Spec 17: API quản lý Vai trò, Quyền và gán Vai trò

## Yêu cầu

Branch dự kiến: `feature/access-admin-api` · Slice A (RBAC) của tái cấu trúc ba repo. Không viết test mới (Phase 7); xác minh bằng typecheck, lint, build, Swagger và chạy tay. Test cũ chỉ sửa import/hằng số theo tên mới, không đổi ý nghĩa assertion.

### Solution

- `modules/identity/access/`: `admin-role.controller.ts`, `access.service.ts`, `dto/`. `IdentityModule` export `AccessService`.
- API: liệt kê Quyền (enum, kèm nhóm); CRUD Vai trò (tên + danh sách Quyền); gán/bỏ Vai trò cho Tài khoản nội bộ (nhiều Vai trò mỗi tài khoản).
- Bất biến: Vai trò `Admin` read-only, luôn bằng toàn bộ enum; Vai trò hệ thống `Admin`, `Staff` không xoá được; đúng một Tài khoản Admin active — không vô hiệu hoá/xoá/gỡ Vai trò Admin của tài khoản đó.
- Đổi Quyền của Vai trò hoặc gán Vai trò → tăng `sessionVersion` của các tài khoản bị ảnh hưởng; mọi thay đổi ghi audit (`auditLog.record(tx, …)` trong cùng transaction).
- Sinh lại `docs/openapi/openapi.json` (nếu task 14 đã merge).

### Acceptance criteria

- Chạy tay: tạo Vai trò, tick Quyền, gán cho Staff → Staff đăng nhập lại có Quyền mới; refresh token cũ bị từ chối; sửa/xoá Vai trò `Admin` bị từ chối; gỡ Admin khỏi tài khoản Admin duy nhất bị từ chối; bản ghi audit có đủ.
- Khi đã có Admin đang hoạt động, lệnh CLI `create-admin` không được tạo thêm Admin đang hoạt động; cần kiểm chứng cả trường hợp CLI và API.

## Kế hoạch

### Guide 17: Kiểm chứng closure tạo Admin (`guide.md`)

#### Điểm sửa

- [StaffAccountService](../../../../../src/modules/user-profile/application/staff-account.service.ts): quản lý tài khoản nhân viên.
- [StaffAccountService test](../../../../../src/modules/user-profile/application/staff-account.service.spec.ts): kiểm tra tạo và quản lý nhân viên.

#### Luồng bất biến

1. Khoá dòng Vai trò hệ thống `Admin` bằng `FOR UPDATE`.
2. Tìm `userRole` đang gắn Vai trò `Admin` với tài khoản `ACTIVE`.
3. Nếu tồn tại, ném `409 An active Admin account already exists`.
4. Chỉ tạo user/audit trong cùng transaction khi guard pass.

#### Kiểm tra

```bash
npm run test -- src/modules/user-profile/application/staff-account.service.spec.ts
npm run test:e2e -- test/admin/user-profile/admin-staff.e2e-spec.ts
```

#### Lưu ý

- Không tạo Admin qua HTTP; mọi caller của `InternalAccountService.create` đều đi qua guard.
- Chạy migration trước bộ E2E nếu DB test thiếu cột mới.

### Plan 17: API quản lý Vai trò, Quyền và Admin duy nhất (`plan.md`)

#### Phạm vi đã triển khai

1. API RBAC, CRUD Vai trò, gán/gỡ Vai trò và bất biến hệ thống.
2. Đóng guard tạo Admin: khoá dòng Vai trò `Admin`, kiểm tra Admin active trong transaction.
3. Audit và thu hồi phiên khi thay đổi Vai trò/Quyền.
4. Kiểm chứng unit và E2E cho CLI và API.

#### Chuỗi thực hiện

- [x] Bổ sung guard tạo tài khoản trong `InternalAccountService.create`.
- [x] Bổ sung test unit từ chối Admin thứ hai.
- [x] Bổ sung E2E CLI: tạo Admin, trùng email, tạo song song, mật khẩu, tham số.
- [x] Chạy unit/E2E/E2E RBAC liên quan.
- [x] Cập nhật spec, bảng tổng hợp và report.

#### Rủi ro

- DB E2E phải được migrate đầy đủ trước khi chạy toàn bộ suite RBAC/category.
- Một số assertion chạy tay manual cần môi trường throwaway độc lập.

## Kết quả

### Report 17 (`report.md`)

- **PR:** #83
- **Ngày merge:**

#### Đã làm

- `src/modules/identity/access/`: `AccessService` (export từ `IdentityModule`), `AdminRoleController`, `dto/`. API (mọi route dưới `/api/v1`):

| Route                                                                                                           | Permission                               |
| --------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `GET /admin/permissions` (Quyền kèm nhóm theo tiền tố), `GET /admin/roles` (phân trang), `GET /admin/roles/:id` | `ADMINISTRATION_ROLE_VIEW`               |
| `POST /admin/roles`, `PATCH /admin/roles/:id`, `DELETE /admin/roles/:id`                                        | `ADMINISTRATION_ROLE_MANAGE`             |
| `GET /admin/internal-accounts/:accountId/roles`                                                                 | `ADMINISTRATION_INTERNAL_ACCOUNT_VIEW`   |
| `PUT` / `DELETE /admin/internal-accounts/:accountId/roles/:roleId` (gán / gỡ, nhiều Vai trò mỗi tài khoản)      | `ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE` |

- Mọi thay đổi ảnh hưởng Quyền hiệu lực của tài khoản (gán, gỡ Vai trò; đổi Quyền hoặc tên của Vai trò đang được gán) chạy trong **một `prisma.`**: thay đổi + `session_version += 1` + thu hồi refresh token còn hiệu lực của mọi tài khoản bị ảnh hưởng + `auditLog.record(tx, …)` (`role.create|update|delete`, `account.role.assign|remove`). Theo đúng luồng disable, vì `/auth/refresh` không so `sessionVersion`. Gán lặp lại (đã giữ Vai trò) là no-op: không ghi audit, không thu hồi phiên.
- Bất biến:
  - Vai trò `Admin`: mọi sửa (Quyền, tên, mô tả) bị từ chối (409), Quyền luôn bằng enum trong code.
  - Vai trò hệ thống (`Admin`, `Staff`) không xoá được, không đổi tên được (code tra theo tên); `Staff` được sửa Quyền/mô tả.
  - Vai trò `Admin` chỉ gán được khi chưa tài khoản khác giữ (409 nếu có); không gỡ được khỏi Admin active duy nhất (409); tài khoản giữ Vai trò `Admin` không vô hiệu hoá được (`InternalAccountService.setStaffStatus` gọi `AccessService.assertNotAdminHolder`, 409). Không có API xoá tài khoản nội bộ nên "xoá" không có đường vào. Khoá dòng (`FOR UPDATE` Vai trò rồi user, cùng thứ tự ở mọi chỗ) chặn hai request đồng thời cùng gán Admin.
  - Tên Vai trò unique không phân biệt hoa thường (pre-check `mode: insensitive` + unique DB, 409).
- **Quyết định: Vai trò còn đang được gán thì xoá bị TỪ CHỐI (409), không cascade.** Lý do: cascade âm thầm tước Quyền của nhiều tài khoản qua một thao tác xoá; gỡ từng tài khoản là thao tác có chủ đích, có audit và thu hồi phiên riêng. FK `user_roles.role_id` đã là `Restrict` nên DB cũng chặn.
- Swagger: thêm tag `Roles & Permissions`; mô tả "(ADMIN only)" của `admin/staff` đổi thành "(requires ADMINISTRATION_INTERNAL_ACCOUNT_VIEW|MANAGE)", tag `Staff Management` cập nhật. `docs/openapi/openapi.json` sinh lại bằng `npm run openapi:write`.
- Tài liệu: `docs/canonical/architecture/modules/identity.md` §5.3b.

#### Lệch so với spec và rủi ro còn lại

- **Đã xử lý ngày 2026-11-21:** `InternalAccountService.create` khoá dòng Vai trò hệ thống `Admin` trong transaction, rồi từ chối tạo Admin mới nếu đã có tài khoản active đang giữ Vai trò `Admin`. Guard này bao phủ cả CLI và mọi caller của `create`, chặn race đồng thời. Unit test và e2e CLI đã cập nhật và pass.
- Mô tả "(ADMIN only)" của các route catalog (categories, products, sizes, colors) vẫn còn: ngoài phạm vi module `identity`, ticket chỉ yêu cầu `admin/staff`.
- Chưa chạy `npm run postman:sync` (cần khoá Postman thật).
- Danh sách Vai trò phân trang theo `PaginationDto` (mặc định 20).

#### Test cũ đã chạm (chỉ cơ chế)

| File                                                                     | Thay đổi                                                                                                                                                           |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/modules/identity/internal-account/internal-account.service.spec.ts` | Constructor `InternalAccountService` có thêm tham số `AccessService`: truyền stub `{ assertNotAdminHolder: vi.fn() }` ở hai chỗ dựng service; assertion không đổi. |

Không có test mới.

#### Kiểm tra

- `npm run typecheck`, `npm run lint` (chỉ còn warning cũ `no-explicit-any`), `npm run test` (240 pass), `npm run openapi:write` pass; Prettier sạch trên file đã đổi.
- Ngày 2026-11-22: Unit task 17 — 21/21 pass.
- Ngày 2026-11-22: E2E CLI `create-admin` — 7/7 pass.
- Ngày 2026-11-22: E2E RBAC/internal-account — 28/29 pass. Một assertion của role E2E nhận 500 thay vì 404 vì DB E2E hiện tại thiếu cột `categories.source_version`; lỗi nằm ngoài closure Admin và cần migration DB trước khi chạy lại bộ category.

#### Acceptance criteria: chạy tay trên API local

Postgres 17 + Redis 8 docker throwaway (`acc17-pg` :55437, `acc17-redis` :56387, đã xoá sau khi chạy; không đụng DB chia sẻ), `prisma migrate deploy` + `prisma/seed.ts`, API `node dist/main` cổng 3017, kịch bản bằng curl chạy một mạch trên DB mới. Mỗi dòng cuối là mã HTTP; token và `requestId` bị cắt.

- Tạo Vai trò `Merchandiser`, tick Quyền, gán cho Staff: `session_version` 0 → 1, refresh token hoạt động 1 → 0 (bước 5).
- Access token cũ → 401, refresh token cũ → 401 "Refresh token has been revoked" (bước 5).
- Staff đăng nhập lại: claims có `Merchandiser` và `CATALOG_CATEGORY_MANAGE`, gọi được `POST /admin/categories` (bước 6).
- Sửa Quyền Vai trò đang gán: token và refresh token cấp trước đó cùng bị từ chối (bước 7).
- Sửa/xoá `Admin`, gỡ Admin khỏi Admin duy nhất, gán Admin cho tài khoản thứ hai, vô hiệu hoá tài khoản giữ Admin: đều bị từ chối (bước 10).
- Audit: đủ 5 loại dòng (cuối bước 12).

```
== 1. admin: list permissions (grouped)
[{"group":"CATALOG","permissions":["CATALOG_PRODUCT_VIEW","CATALOG_PRODUCT_MANAGE","CATALOG_CATEGORY_VIEW","CATALOG_CATEGORY_MANAGE","CATALOG_PRODUCT_OPTION_VIEW","CATALOG_PRODUCT_OPTION_MANAGE"]},{"group":"ADMINISTRATION","permissions":["ADMINISTRATION_ROLE_VIEW","ADMINISTRATION_ROLE_MANAGE","ADMINISTRATION_INTERNAL_ACCOUNT_VIEW","ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE"]}] [HTTP 200]
== 2. admin: list roles
== 3. create Staff account
{"id":"cd2251e8-306d-4559-9ea8-a1a393590259","email":"staff1@x.com","name":"Staff One","status":"ACTIVE","createdAt":"…","updatedAt":"…"} [HTTP 201]
staff claims before:
{"email":"staff1@x.com","roles":["Staff"],"permissions":["CATALOG_CATEGORY_VIEW","CATALOG_PRODUCT_OPTION_VIEW","CATALOG_PRODUCT_VIEW"],"sessionVersion":0}
-- staff cannot call GET /admin/roles (no ADMINISTRATION_ROLE_VIEW)
{"statusCode":403,"message":"Forbidden resource","requestId":"…"} [HTTP 403]
-- staff cannot create product (no CATALOG_PRODUCT_MANAGE)
{"statusCode":403,"message":"Forbidden resource","requestId":"…"} [HTTP 403]
== 4. admin creates Role 'Merchandiser' ticking permissions
{"id":"5ae5a959-da23-481c-b5fd-af4c413350ae","name":"Merchandiser","description":"Manage categories","isSystem":false,"permissions":["CATALOG_CATEGORY_MANAGE","CATALOG_CATEGORY_VIEW"],"accountCount":0,"createdAt":"…","updatedAt":"…"} [HTTP 201]
-- duplicate name (case-insensitive) rejected
{"statusCode":409,"message":"Role name is already in use","requestId":"…"} [HTTP 409]
-- unknown permission rejected
{"statusCode":400,"message":["each value in permissions must be one of the following values: CATALOG_PRODUCT_VIEW, CATALOG_PRODUCT_MANAGE, CATALOG_CATEGORY_VIEW, CATALOG_CATEGORY_MANAGE, CATALOG_PRODUCT_OPTION_VIEW, CATALOG_PRODUCT_OPTION_MANAGE, ADMINISTRATION_ROLE_VIEW, ADMINISTRATION_ROLE_MANAGE, ADMINISTRATION_INTERNAL_ACCOUNT_VIEW, ADMINISTRATION_INTERNAL_ACCOUNT_MANAGE"],"requestId":"…"} [HTTP 400]
== 5. assign to Staff (staff is logged in meanwhile with old tokens)
before: session_version=0 active_refresh_tokens=1
{"accountId":"cd2251e8-306d-4559-9ea8-a1a393590259","roles":[{"id":"5ae5a959-da23-481c-b5fd-af4c413350ae","name":"Merchandiser","isSystem":false},{"id":"4bd5f380-4f54-4cca-9d0a-e7baf6664a21","name":"Staff","isSystem":true}]} [HTTP 200]
after:  session_version=1 active_refresh_tokens=0
-- idempotent re-assign
{"accountId":"cd2251e8-306d-4559-9ea8-a1a393590259","roles":[{"id":"5ae5a959-da23-481c-b5fd-af4c413350ae","name":"Merchandiser","isSystem":false},{"id":"4bd5f380-4f54-4cca-9d0a-e7baf6664a21","name":"Staff","isSystem":true}]} [HTTP 200]
-- old access token now 401
{"statusCode":401,"message":"Unauthorized","requestId":"…"} [HTTP 401]
-- OLD refresh token rejected
{"statusCode":401,"message":"Refresh token has been revoked — all login sessions have been logged out for security reasons","requestId":"…"} [HTTP 401]
== 6. staff logs in again -> new claims
{"email":"staff1@x.com","roles":["Merchandiser","Staff"],"permissions":["CATALOG_CATEGORY_MANAGE","CATALOG_CATEGORY_VIEW","CATALOG_PRODUCT_OPTION_VIEW","CATALOG_PRODUCT_VIEW"],"sessionVersion":1}
-- staff can now create a category
{"id":"e7d9a4d4-d977-4ba4-a155-f49f78812bd4","parentId":null,"name":"Acc17 Cat","slug":"acc17-cat","description":null,"sortOrder":0,"isVisible":true,"createdAt":"2026-11-13T02:44:55.328Z","updatedAt":
-- new refresh token works
[HTTP 200]
== 7. edit role permissions -> holders' sessions end
{"id":"5ae5a959-da23-481c-b5fd-af4c413350ae","name":"Merchandiser","description":"Manage categories","isSystem":false,"permissions":["CATALOG_CATEGORY_VIEW"],"accountCount":1,"createdAt":"…","updatedAt":"…"} [HTTP 200]
-- token before edit -> 401
{"statusCode":401,"message":"Unauthorized","requestId":"…"} [HTTP 401]
-- refresh from before edit rejected
{"statusCode":401,"message":"Refresh token has been revoked — all login sessions have been logged out for security reasons","requestId":"…"} [HTTP 401]
== 8. list account roles
{"accountId":"cd2251e8-306d-4559-9ea8-a1a393590259","roles":[{"id":"5ae5a959-da23-481c-b5fd-af4c413350ae","name":"Merchandiser","isSystem":false},{"id":"4bd5f380-4f54-4cca-9d0a-e7baf6664a21","name":"Staff","isSystem":true}]} [HTTP 200]
== 9. delete role still assigned -> rejected
{"statusCode":409,"message":"Role is still assigned to 1 account(s); remove it from them first","requestId":"…"} [HTTP 409]
== 10. Admin invariants
-- edit Admin role (permissions)
{"statusCode":409,"message":"The Admin role is read-only: it always holds every permission","requestId":"…"} [HTTP 409]
-- edit Admin role (name)
{"statusCode":409,"message":"The Admin role is read-only: it always holds every permission","requestId":"…"} [HTTP 409]
-- delete Admin role
{"statusCode":409,"message":"System roles cannot be deleted","requestId":"…"} [HTTP 409]
-- delete Staff (system) role
{"statusCode":409,"message":"System roles cannot be deleted","requestId":"…"} [HTTP 409]
-- rename Staff (system) role
{"statusCode":409,"message":"System roles cannot be renamed","requestId":"…"} [HTTP 409]
-- remove Admin role from the sole active Admin
{"statusCode":409,"message":"The sole active Admin account cannot lose the Admin role","requestId":"…"} [HTTP 409]
-- assign Admin role to a second account
{"statusCode":409,"message":"The Admin role is already assigned to another account","requestId":"…"} [HTTP 409]
-- disable the Admin (via staff endpoint: not a Staff account)
{"statusCode":404,"message":"Staff account not found","requestId":"…"} [HTTP 404]
-- disable guard: force-grant Admin role to the Staff account by SQL, then disable it
{"statusCode":409,"message":"The sole active Admin account cannot be disabled","requestId":"…"} [HTTP 409]
ACTIVE
== 11. remove the custom role from Staff, then delete the role
{"accountId":"cd2251e8-306d-4559-9ea8-a1a393590259","roles":[{"id":"4bd5f380-4f54-4cca-9d0a-e7baf6664a21","name":"Staff","isSystem":true}]} [HTTP 200]
{"statusCode":404,"message":"The account does not hold this role","requestId":"…"} [HTTP 404]
 [HTTP 204]
-- role 404
{"statusCode":404,"message":"Role not found","requestId":"…"} [HTTP 404]
== 12. audit rows
role.create|role|5ae5a959|t|-|{"name": "Merchandiser", "description": "Manage categories", "permissions": ["CATALOG_CATEGORY_MANAGE", "CATAL
account.role.assign|user|cd2251e8|t|{"roles": ["Staff"]}|{"roles": ["Merchandiser", "Staff"], "assigned": "Merchandiser"}
role.update|role|5ae5a959|t|{"name": "Merchandiser", "description": "Manage categories", "permissi|{"name": "Merchandiser", "description": "Manage categories", "permissions": ["CATALOG_CATEGORY_VIEW"], "sessio
account.role.remove|user|cd2251e8|t|{"roles": ["Merchandiser", "Staff"]}|{"roles": ["Staff"], "removed": "Merchandiser"}
role.delete|role|5ae5a959|t|{"name": "Merchandiser", "description": "Manage categories", "permissi|-
-- audit rows count by action
account.role.assign|1
account.role.remove|1
role.create|1
role.delete|1
role.update|1
```

### Metric 17 (`metric.md`)

#### Kiểm chứng thực tế

| Hạng mục                  | Kết quả                                  |
| ------------------------- | ---------------------------------------- |
| Unit task 17              | 21/21 pass                               |
| E2E CLI `create-admin`    | 7/7 pass                                 |
| E2E RBAC/internal-account | 28/29 pass; 1 lỗi môi trường DB category |

#### Số liệu token

- Chưa ghi token phiên thực tế; cần chạy `npm run tokens -- latest --md` trong phiên có bản ghi token hợp lệ.
- Không ghi số ước lượng vì quy ước yêu cầu số đo thực tế.
