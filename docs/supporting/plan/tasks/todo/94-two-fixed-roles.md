---
status: todo
pr:
blocked-by: []
---

# Replace configurable RBAC with two fixed roles

Cross-repo blocked by: —

Work Item: `P2-IDN-BE-94` trong Phase 2 (workspace `docs/supporting/business-implementation/phases/phase-2.md`).

## Yêu cầu

**Vấn đề.** Code đang chạy theo [ADR 0021](../../../../canonical/adr/0021-rbac-permissions-per-route.md): Admin tạo Vai trò tuỳ biến, sửa Quyền của Vai trò, gán nhiều Vai trò cho một Tài khoản nội bộ. [ADR 0022](../../../../canonical/adr/0022-two-fixed-roles-and-link-based-activation.md) chốt chỉ còn hai Vai trò cố định, Admin và Quản lý shop, và bỏ hẳn ba bảng `roles`, `role_permissions`, `user_roles` (người dùng chốt 2026-12-07). Nguồn nghiệp vụ: [business/02 §1, §3.2](../../../../canonical/business/02-actors-permissions.md).

**Phạm vi.**

- [ ] Quyền của mỗi Vai trò là hằng số trong code, tính từ `AccountType`: `ADMIN` có toàn bộ enum `Permission`, `STAFF` có đúng các Quyền theo ma trận business/02 §3.2, `CUSTOMER` không có Quyền nào. `@Authorize(Permission…)` ở từng route giữ nguyên cách dùng.
- [ ] Access token và `GET /auth/me` (sẽ thành `GET /me` ở Ticket 100) vẫn trả `permissions`, giờ tính từ hằng số. Bỏ `roles` dạng mảng Vai trò tuỳ biến; Tài khoản nội bộ trả Vai trò là `ADMIN` hoặc `STAFF`.
- [ ] Gỡ 9 route: `GET /admin/permissions`, CRUD `/admin/roles`, `GET`/`PUT`/`DELETE /admin/internal-accounts/:accountId/roles*`. Gỡ `identity/access/admin/**`, `AccessService` phần CRUD và gán Vai trò, `AccountRoleService`, `RoleRepository` và DTO tương ứng.
- [ ] Gỡ `ADMINISTRATION_ROLE_VIEW` và `ADMINISTRATION_ROLE_MANAGE` khỏi enum `Permission`.
- [ ] Migration xoá `user_roles`, `role_permissions`, `roles`. Không còn seed Vai trò. Sửa comment của `User.role` trong `prisma/schema/identity.prisma`.
- [ ] `StaffResponseDto` bỏ danh sách Vai trò tuỳ biến; trả `role: 'STAFF'`.
- [ ] Bất biến Admin duy nhất (không vô hiệu hoá, CLI không tạo Admin thứ hai) giữ nguyên, nay dựa trên `AccountType` thay vì Vai trò `Admin`.
- [ ] Test: unit cho bảng Quyền của `STAFF` khớp business/02 §3.2 (mỗi dòng "—" của Quản lý shop là một Quyền `STAFF` không có); e2e Staff gọi route chỉ Admin thì `403`; gỡ `test/admin/identity/roles.e2e-spec.ts` phần CRUD Vai trò, giữ phần phân tách bốn actor.
- [ ] Viết lại `architecture/modules/identity.md` §5.3b và §10 cho khớp; `architecture/11-database.md` bỏ `Role`, `RolePermission`, `UserRole`; `architecture/05-auth-security.md` §9.2 gạch dòng Vai trò tuỳ biến; ADR 0022 cập nhật "Trạng thái triển khai".

**Ngoài phạm vi.** Màn hình CMS (CMS Ticket 12). Lời mời và luồng mật khẩu (Ticket 96, 97).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI không còn 9 route Vai trò; đây là Breaking Change, Contract Version tăng minor.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
