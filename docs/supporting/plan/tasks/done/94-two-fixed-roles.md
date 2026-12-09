---
status: done
pr: #249
blocked-by: []
---

# Replace configurable RBAC with two fixed roles

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Code đang chạy theo [ADR 0021](../../../../canonical/adr/0021-rbac-permissions-per-route.md): Admin tạo Vai trò tuỳ biến, sửa Quyền của Vai trò, gán nhiều Vai trò cho một Tài khoản nội bộ. [ADR 0022](../../../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md) chốt chỉ còn hai Vai trò cố định, Admin và Quản lý shop, và bỏ hẳn ba bảng `roles`, `role_permissions`, `user_roles` (người dùng chốt 2026-12-07). Nguồn nghiệp vụ: [business/02 §1, §3.2](../../../../canonical/business/02-actors-permissions.md).

**Phạm vi.**

- [ ] Quyền của mỗi Vai trò là hằng số trong code, tính từ `AccountType`: `ADMIN` có toàn bộ enum `Permission`, `STAFF` có đúng các Quyền theo ma trận business/02 §3.2, `CUSTOMER` không có Quyền nào. 94 kiểm ma trận với enum đang có; 101 bổ sung hai Quyền Khách hàng và mở rộng test ma trận tương ứng, không yêu cầu route/enum tương lai phải có trước khi 94 merge. Hằng số đặt cạnh enum ở `src/security/contracts/` vì guard trong `security/` không được import `modules/`. `@Authorize(Permission…)` ở từng route giữ nguyên cách dùng.
  - Còn thiếu một phần: dòng "Nhập kho, điều chỉnh Tồn kho" và "Kiểm kê" (✅) chưa map được vì route Tồn kho còn dùng `CATALOG_PRODUCT_MANAGE`; Staff vẫn `403` ở adjust, counts, confirm. Hoãn sang Ticket 65 (thêm `OPERATIONS_INVENTORY_*` và cấp cho `STAFF`). `ADMIN`, `CUSTOMER` và các dòng còn lại của `STAFF` đã xong.
- [x] `PermissionsGuard` tính Quyền từ `accountType` trong access token qua hằng số trên. Bỏ claim `permissions` và claim `roles` (tên Vai trò tuỳ biến; `accountType` đã đủ) khỏi `JwtPayload` (`src/security/contracts/jwt-payload.ts`) và khỏi `role-claims.service.ts`: Quyền không còn đọc từ DB lúc login/refresh, và đổi ma trận Quyền có hiệu lực ngay khi phát hành, không chờ token cũ hết hạn. Client đọc Quyền từ `GET /auth/me` (thành `GET /me` ở Ticket 100), không decode JWT; báo CMS Ticket 12.
- [x] `GET /auth/me` vẫn trả `permissions`, giờ tính từ hằng số. Bỏ `roles` dạng mảng Vai trò tuỳ biến; Tài khoản nội bộ trả Vai trò là `ADMIN` hoặc `STAFF`.
- [x] Gỡ 9 route: `GET /admin/permissions`, CRUD `/admin/roles`, `GET`/`PUT`/`DELETE /admin/internal-accounts/:accountId/roles*`. Gỡ `src/modules/auth/admin/` (`controllers/admin-role.controller.ts`, DTO `create-role`, `update-role`, `role-response`, `permission-group-response`, `account-roles-response`, `role-summary-response`, mapper), `services/roles/role.service.ts`, `services/roles/role-assignment.service.ts`, `services/contracts/role.repository.ts`, `data/prisma/prisma-role.repository.ts` và phần Vai trò trong `models/role.model.ts`, `models/role-rules.ts`. `role-claims.service.ts` chỉ còn trả Vai trò từ `AccountType`, hoặc gỡ nếu không còn việc.
- [x] `user-profile` thôi đọc `user_roles`/`roles` (ADR 0023 mục Hệ quả): gỡ `src/modules/user-profile/admin/dto/role-summary-response.dto.ts` và phần Vai trò trong `prisma-staff-account.repository.ts`.
- [x] Gỡ `ADMINISTRATION_ROLE_VIEW` và `ADMINISTRATION_ROLE_MANAGE` khỏi enum `Permission`.
- [x] Migration xoá `user_roles`, `role_permissions`, `roles`. Không còn seed Vai trò. Sửa comment của `User.role` trong `prisma/schema/identity.prisma`.
- [x] `StaffResponseDto` bỏ danh sách Vai trò tuỳ biến (`RoleSummaryResponseDto`); trả `role: 'STAFF'`. Cả hai bản `RoleSummaryResponseDto` (ở `auth` và `user-profile`) đều gỡ, OpenAPI không còn schema này.
- [x] Bất biến Admin duy nhất (không vô hiệu hoá, seed `npm run db:seed` không tạo Admin thứ hai, ADR 0023) giữ nguyên, nay dựa trên `AccountType` thay vì Vai trò `Admin`.
- [x] Test: unit cho bảng Quyền của `STAFF` khớp business/02 §3.2 (mỗi dòng "—" của Quản lý shop là một Quyền `STAFF` không có); e2e Staff gọi route chỉ Admin thì `403`; gỡ `test/admin/auth/admin-roles.e2e-spec.ts` và phần CRUD Vai trò trong `test/admin/auth/roles.e2e-spec.ts`, giữ phần phân tách bốn actor; unit `permissions.guard.spec.ts` tính Quyền từ `accountType`, token không có claim `permissions`.
- [x] Chuyển fixture dùng Vai trò/Quyền tuỳ biến trong `test/support/test-accounts.ts`, `create-test-user.ts` và các suite gọi chúng sang ba loại Tài khoản cố định. Không chỉ xoá hai suite Vai trò: giữ coverage cho route được phép/bị cấm và bốn actor, rà cả seed và kiểm thử seed đồng thời. Không tạo Vai trò giả chỉ để giữ test cũ.
- [x] Viết lại `architecture/modules/auth.md` §5.4 và §10, `user-profile.md` §6 cho khớp; `architecture/11-database.md` bỏ `Role`, `RolePermission`, `UserRole`; `architecture/modules/auth.md` §10 gạch dòng Vai trò tuỳ biến, và mọi chỗ ghi Quyền lấy từ claim `permissions` của token; `architecture/03-api.md` dòng "Quyền lấy từ claim `permissions`" (§1) đổi thành tính từ `accountType`; comment đầu `src/security/contracts/permission.enum.ts` ("migration cấp cho Vai trò Admin", `role_permissions`); ADR 0022 cập nhật "Trạng thái triển khai".

**Ngoài phạm vi.** Màn hình CMS (CMS Ticket 12; CMS lấy Quyền từ `/auth/me` hoặc `/me`, không từ JWT). Lời mời và luồng mật khẩu (Ticket 96, 97, 103, 104).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện).

**Tiêu chí hoàn tất.**

- [x] OpenAPI không còn 9 route Vai trò; đây là Breaking Change, Contract Version tăng minor.
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

- Hằng số Quyền ở `src/security/contracts/role-permissions.ts`: `ADMIN_PERMISSIONS` (toàn bộ enum), `STAFF_PERMISSIONS`, `permissionsOf(accountType)` (`CUSTOMER` và loại lạ: rỗng). `PermissionsGuard` tính Quyền từ claim `role` mỗi request; claim `permissions`/`roles` không còn trong `JwtPayload` và token, claim `permissions` của token cũ bị bỏ qua. `role-claims.service.ts` gỡ hẳn (không còn việc). `GET /auth/me` trả `role` và `permissions` (sắp xếp) tính từ hằng số, không còn `roles`.
- `STAFF_PERMISSIONS` = `CATALOG_PRODUCT_VIEW`, `CATALOG_CATEGORY_VIEW`, `CATALOG_PRODUCT_OPTION_VIEW` (giữ đúng hành vi cũ của Vai trò `Staff`). Cách hiểu ma trận business/02 §3.2 với enum hiện có: dòng "—" về Sản phẩm/Biến thể, size/màu, giá và Giá khuyến mãi, Voucher, Tài khoản Quản lý shop → Staff không có `CATALOG_PRODUCT_MANAGE`, `CATALOG_PRODUCT_OPTION_MANAGE`, `PRICING_*` (cả `_VIEW`), `ADMINISTRATION_INTERNAL_ACCOUNT_*` (cả `_VIEW`, vì "chỉ Admin quản lý Tài khoản nội bộ"); ma trận không có dòng Danh mục, coi là cấu hình hàng hoá của Admin (§1) nên Staff không có `CATALOG_CATEGORY_MANAGE`; Staff giữ Quyền xem hàng hoá để vận hành. Dòng "Nhập kho, điều chỉnh Tồn kho" (✅) chưa map được: route Tồn kho còn dùng `CATALOG_PRODUCT_MANAGE` nên Staff vẫn 403 khi điều chỉnh, tới khi Ticket 65 thêm `OPERATIONS_INVENTORY_*`.
- Gỡ 9 route Vai trò, `src/modules/auth/admin/`, `RoleService`, `RoleAssignmentService`, `RoleClaimsService`, `RoleRepository` + adapter Prisma, `role.model.ts`, `role-rules.ts`, tag Swagger "Roles & Permissions", cả hai `RoleSummaryResponseDto`; bỏ `ADMINISTRATION_ROLE_VIEW/MANAGE`. `StaffResponseDto` trả `role: 'STAFF'`; `user-profile` không đọc bảng Vai trò.
- Admin duy nhất dựa trên `AccountType`: `AuthService.changeStatus` từ chối vô hiệu hoá Tài khoản `ADMIN` (409 `The Admin account cannot be disabled`); seed và `ensureSingleAdmin` không còn tham số/bước Vai trò. `npm run db:seed` chạy lại được trên DB đã migrate.
- Migration `20261209100000_drop_custom_roles` xoá `user_roles`, `role_permissions`, `roles` (SQL sinh bằng `prisma migrate diff`, áp bằng `migrate deploy`). Sửa comment `AccountType`/`User.role` ở `identity.prisma`.
- Test: `role-permissions.spec.ts` (mỗi dòng "—" là một Quyền `STAFF` không có, mọi Quyền đều được cấp hoặc bị một dòng chặn, Admin ⊇ Staff); `permissions.guard.spec.ts` tính từ `role`, token khai thêm `permissions` vẫn bị từ chối; `auth.service.spec.ts` chặn vô hiệu hoá `ADMIN`; e2e `roles.e2e-spec.ts` giữ phần bốn actor và thêm: Staff 403 ở route chỉ Admin (`/admin/staff`, `/admin/vouchers`, sale prices, `POST /admin/sizes`), Staff đọc `/admin/products` 200, token Staff giả claim Quyền Admin vẫn 403, `/auth/me` trả Quyền theo loại Tài khoản và token không có claim `permissions`/`roles`. Gỡ `admin-roles.e2e-spec.ts`. Fixture `TestAccounts.withPermissions` gỡ; sale-prices/vouchers bỏ tài khoản "chỉ xem" (không còn biểu diễn được), Admin đọc 200 và Staff 403 mọi route; inventory dùng Admin thay Vai trò tuỳ biến.
- OpenAPI: `docs/openapi/openapi.json` sinh lại, mất 5 path (9 operation) Vai trò và 7 schema (`RoleSummaryResponseDto`, `RoleResponseDto`, `PaginatedRoleResponseDto`, `CreateRoleDto`, `UpdateRoleDto`, `PermissionGroupResponseDto`, `AccountRolesResponseDto`); `MeResponseDto` bỏ `roles`, `StaffResponseDto` đổi `roles` → `role`, enum `Permission` bỏ 2 giá trị. Contract Version tăng minor do CI (`openapi-version.yml` + `scripts/next-contract-version.sh`, oasdiff breaking → minor) khi merge vào `dev`, không tag tay.
- Kiểm: `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `lint:boundaries:check`, `conventions:check`, `swagger:check` đạt.
- Câu hỏi mở, cần người viết ma trận business/02 §3.2 xác nhận: ma trận chỉ ghi "—" cho hành động sửa ("Đặt giá bán và Giá khuyến mãi", "Tạo, sửa, vô hiệu Voucher", quản lý Tài khoản nội bộ). Code hiện chặn Staff cả Quyền xem tương ứng (`PRICING_SALE_PRICE_VIEW`, `PRICING_VOUCHER_VIEW`, `ADMINISTRATION_INTERNAL_ACCOUNT_VIEW`). Nếu ma trận cho Staff xem, thêm ba Quyền này vào `STAFF_PERMISSIONS` và sửa `role-permissions.spec.ts` cùng e2e sale-prices/vouchers/admin-staff.
- Coverage xem/sửa: với hai Vai trò cố định, không Tài khoản nào có `*_VIEW` mà thiếu `*_MANAGE` của giá và Voucher, nên e2e không còn ca "chỉ xem". Luật "phải có mọi Quyền khai báo" của guard được giữ ở unit `permissions.guard.spec.ts` ("requires every declared permission"); e2e kiểm Admin `200` và Staff `403`.
- Báo CMS Ticket 12: gỡ module `roles`/`InternalAccountRoles.vue`, đọc Quyền từ `GET /auth/me` (không decode JWT), `StaffResponseDto.roles` thành `role`.
