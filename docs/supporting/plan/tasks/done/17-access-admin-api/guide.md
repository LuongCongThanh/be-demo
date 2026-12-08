---
status: done
---

# Guide 17: Kiểm chứng closure tạo Admin

## Điểm sửa

- [StaffAccountService](../../../../../../src/modules/user-profile/application/staff-account.service.ts): quản lý tài khoản nhân viên.
- [StaffAccountService test](../../../../../../src/modules/user-profile/application/staff-account.service.spec.ts): kiểm tra tạo và quản lý nhân viên.

## Luồng bất biến

1. Khoá dòng Vai trò hệ thống `Admin` bằng `FOR UPDATE`.
2. Tìm `userRole` đang gắn Vai trò `Admin` với tài khoản `ACTIVE`.
3. Nếu tồn tại, ném `409 An active Admin account already exists`.
4. Chỉ tạo user/audit trong cùng transaction khi guard pass.

## Kiểm tra

```bash
npm run test -- src/modules/user-profile/application/staff-account.service.spec.ts
npm run test:e2e -- test/admin/user-profile/admin-staff.e2e-spec.ts
```

## Lưu ý

- Không tạo Admin qua HTTP; mọi caller của `InternalAccountService.create` đều đi qua guard.
- Chạy migration trước bộ E2E nếu DB test thiếu cột mới.
