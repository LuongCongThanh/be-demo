---
status: todo
pr:
blocked-by: []
---

# Replace configurable RBAC with two fixed roles

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Code đang chạy theo [ADR 0021](../../../../canonical/adr/0021-rbac-permissions-per-route.md): Admin tạo Vai trò tuỳ biến, sửa Quyền của Vai trò, gán nhiều Vai trò cho một Tài khoản nội bộ. [ADR 0022](../../../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md) chốt chỉ còn hai Vai trò cố định, Admin và Quản lý shop, và bỏ hẳn ba bảng `roles`, `role_permissions`, `user_roles` (người dùng chốt 2026-12-07). Nguồn nghiệp vụ: [business/02 §1, §3.2](../../../../canonical/business/02-actors-permissions.md).

**Phạm vi.**

- [ ] Quyền của mỗi Vai trò là hằng số trong code, tính từ `AccountType`: `ADMIN` có toàn bộ enum `Permission`, `STAFF` có đúng các Quyền theo ma trận business/02 §3.2, `CUSTOMER` không có Quyền nào. 94 kiểm ma trận với enum đang có; 101 bổ sung hai Quyền Khách hàng và mở rộng test ma trận tương ứng, không yêu cầu route/enum tương lai phải có trước khi 94 merge. Hằng số đặt cạnh enum ở `src/security/contracts/` vì guard trong `security/` không được import `modules/`. `@Authorize(Permission…)` ở từng route giữ nguyên cách dùng.
- [ ] `PermissionsGuard` tính Quyền từ `accountType` trong access token qua hằng số trên. Bỏ claim `permissions` và claim `roles` (tên Vai trò tuỳ biến; `accountType` đã đủ) khỏi `JwtPayload` (`src/security/contracts/jwt-payload.ts`) và khỏi `role-claims.service.ts`: Quyền không còn đọc từ DB lúc login/refresh, và đổi ma trận Quyền có hiệu lực ngay khi phát hành, không chờ token cũ hết hạn. Client đọc Quyền từ `GET /auth/me` (thành `GET /me` ở Ticket 100), không decode JWT; báo CMS Ticket 12.
- [ ] `GET /auth/me` vẫn trả `permissions`, giờ tính từ hằng số. Bỏ `roles` dạng mảng Vai trò tuỳ biến; Tài khoản nội bộ trả Vai trò là `ADMIN` hoặc `STAFF`.
- [ ] Gỡ 9 route: `GET /admin/permissions`, CRUD `/admin/roles`, `GET`/`PUT`/`DELETE /admin/internal-accounts/:accountId/roles*`. Gỡ `src/modules/auth/admin/` (`controllers/admin-role.controller.ts`, DTO `create-role`, `update-role`, `role-response`, `permission-group-response`, `account-roles-response`, `role-summary-response`, mapper), `services/roles/role.service.ts`, `services/roles/role-assignment.service.ts`, `services/contracts/role.repository.ts`, `data/prisma/prisma-role.repository.ts` và phần Vai trò trong `models/role.model.ts`, `models/role-rules.ts`. `role-claims.service.ts` chỉ còn trả Vai trò từ `AccountType`, hoặc gỡ nếu không còn việc.
- [ ] `user-profile` thôi đọc `user_roles`/`roles` (ADR 0023 mục Hệ quả): gỡ `src/modules/user-profile/admin/dto/role-summary-response.dto.ts` và phần Vai trò trong `prisma-staff-account.repository.ts`.
- [ ] Gỡ `ADMINISTRATION_ROLE_VIEW` và `ADMINISTRATION_ROLE_MANAGE` khỏi enum `Permission`.
- [ ] Migration xoá `user_roles`, `role_permissions`, `roles`. Không còn seed Vai trò. Sửa comment của `User.role` trong `prisma/schema/identity.prisma`.
- [ ] `StaffResponseDto` bỏ danh sách Vai trò tuỳ biến (`RoleSummaryResponseDto`); trả `role: 'STAFF'`. Cả hai bản `RoleSummaryResponseDto` (ở `auth` và `user-profile`) đều gỡ, OpenAPI không còn schema này.
- [ ] Bất biến Admin duy nhất (không vô hiệu hoá, seed `npm run db:seed` không tạo Admin thứ hai, ADR 0023) giữ nguyên, nay dựa trên `AccountType` thay vì Vai trò `Admin`.
- [ ] Test: unit cho bảng Quyền của `STAFF` khớp business/02 §3.2 (mỗi dòng "—" của Quản lý shop là một Quyền `STAFF` không có); e2e Staff gọi route chỉ Admin thì `403`; gỡ `test/admin/auth/admin-roles.e2e-spec.ts` và phần CRUD Vai trò trong `test/admin/auth/roles.e2e-spec.ts`, giữ phần phân tách bốn actor; unit `permissions.guard.spec.ts` tính Quyền từ `accountType`, token không có claim `permissions`.
- [ ] Chuyển fixture dùng Vai trò/Quyền tuỳ biến trong `test/support/test-accounts.ts`, `create-test-user.ts` và các suite gọi chúng sang ba loại Tài khoản cố định. Không chỉ xoá hai suite Vai trò: giữ coverage cho route được phép/bị cấm và bốn actor, rà cả seed và kiểm thử seed đồng thời. Không tạo Vai trò giả chỉ để giữ test cũ.
- [ ] Viết lại `architecture/modules/auth.md` §5.4 và §10, `user-profile.md` §6 cho khớp; `architecture/11-database.md` bỏ `Role`, `RolePermission`, `UserRole`; `architecture/05-auth-security.md` §9.2 gạch dòng Vai trò tuỳ biến, và mọi chỗ ghi Quyền lấy từ claim `permissions` của token; `architecture/03-api.md` dòng "Quyền lấy từ claim `permissions`" (§1) đổi thành tính từ `accountType`; comment đầu `src/security/contracts/permission.enum.ts` ("migration cấp cho Vai trò Admin", `role_permissions`); ADR 0022 cập nhật "Trạng thái triển khai".

**Ngoài phạm vi.** Màn hình CMS (CMS Ticket 12; CMS lấy Quyền từ `/auth/me` hoặc `/me`, không từ JWT). Lời mời và luồng mật khẩu (Ticket 96, 97, 103, 104).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện). Rebase/tạo lại migration chưa phát hành sau ticket đứng trước khi cần; không chạy migration hoặc deploy riêng mỗi PR. Bản triển khai cuối chờ Backend, CMS và Storefront cùng sẵn sàng (ADR 0026).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI không còn 9 route Vai trò; đây là Breaking Change, Contract Version tăng minor.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
