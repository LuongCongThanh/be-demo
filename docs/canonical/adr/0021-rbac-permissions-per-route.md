---
status: accepted
date: 2026-12-07
implementation: done
supersedes: [0005]
superseded-by: [0022]
---

# Back-office phân quyền theo Quyền của Vai trò do Admin cấu hình

## Bối cảnh

[ADR 0005](./0005-four-actor-authorization-model.md) chặn quyền ở server bằng `@Roles` trên từng route, với danh sách vai trò cố định `STAFF`/`ADMIN` lưu ở cột `users.role`. Với mô hình đó Admin không cấu hình được Staff làm được gì: muốn đổi phải sửa code (Ticket 15, mục Problem Statement). Tickets 15–17 đã đổi sang RBAC; ADR này ghi lại mô hình đang chạy và thay phần `@Roles` của ADR 0005. Bốn actor, một endpoint đăng nhập, mất hiệu lực phiên và audit vẫn theo ADR 0005.

## Quyết định

- **Quyền** (`Permission`) là enum cố định trong code (`src/security/contracts/permission.enum.ts`), nhóm theo tiền tố `CATALOG_*`, `PRICING_*`, `ADMINISTRATION_*`. Thêm Quyền là thêm giá trị enum kèm migration cấp nó cho Vai trò `Admin`.
- **Vai trò** là tập Quyền có tên, lưu ở `roles`, `role_permissions` (`permission` là chuỗi giá trị enum), `user_roles` (`prisma/schema/identity.prisma`). Một Tài khoản nội bộ có thể có nhiều Vai trò. _(Bị thay bởi [ADR 0022](./0022-two-fixed-roles-and-link-based-activation.md): mỗi Tài khoản nội bộ có đúng một trong hai Vai trò cố định.)_
- `Admin` và `Staff` là Vai trò hệ thống (`is_system`): không xoá, không đổi tên. Quyền của `Admin` luôn bằng toàn bộ enum, tính trong code, không sửa được. `Staff` sửa được Quyền. Admin tạo thêm Vai trò tuỳ biến qua `/admin/roles` (Ticket 17). _(Bị thay bởi [ADR 0022](./0022-two-fixed-roles-and-link-based-activation.md): không sửa Quyền của `Staff`, không có Vai trò tuỳ biến.)_
- Đúng một Tài khoản active giữ Vai trò `Admin`: không gán `Admin` cho tài khoản thứ hai, không gỡ `Admin` khỏi tài khoản active duy nhất, không vô hiệu hoá tài khoản đang giữ nó.
- Mỗi route back-office khai tường minh Quyền cần có bằng `@Authorize(Permission…)`; tài khoản phải có **mọi** Quyền khai báo (`PermissionsGuard`).
- Loại tài khoản tách khỏi Quyền: `users.role` (`AccountType`: `CUSTOMER`, `STAFF`, `ADMIN`) là danh tính, không phải Vai trò. Route chỉ cho Khách hàng khai `@AuthorizeAccountType('CUSTOMER')` (`AccountTypeGuard`), vì Khách hàng không có Quyền back-office nào.
- Access token mang `roles[]`, `permissions[]`, tính lúc đăng nhập và refresh từ `user_roles` → `role_permissions` (`AccessClaimsService`); guard không đọc Quyền từ DB ở mỗi request. `GET /auth/me` trả hai danh sách này.
- Gán, gỡ Vai trò, hoặc đổi Quyền hay tên của Vai trò đang được gán: trong một transaction, tăng `session_version`, thu hồi refresh token còn hiệu lực của mọi tài khoản bị ảnh hưởng, và ghi `audit_logs`.

## Các phương án đã cân nhắc

- **Giữ vai trò cố định và `@Roles`** (ADR 0005): bị loại vì Admin không cấu hình được Quyền cho Staff (Ticket 15).
- **Xoá Vai trò đang được gán theo kiểu cascade**: bị loại vì một thao tác xoá sẽ âm thầm tước Quyền của nhiều tài khoản; gỡ từng tài khoản là thao tác có chủ đích, có audit và thu hồi phiên riêng (Ticket 17). Xoá Vai trò còn được gán trả `409`; FK `user_roles.role_id` là `Restrict`.

## Hệ quả

- Đổi Quyền có hiệu lực ngay: `jwt.strategy.ts` so `sessionVersion` mỗi request nên access token cũ bị từ chối, và refresh token cũ đã bị thu hồi.
- `/auth/refresh` không tự so `session_version`. Mọi chỗ mới tăng `session_version` phải thu hồi refresh token trong cùng transaction, hoặc thêm kiểm tra phiên bản ở refresh (Ticket 16, report).
- Token Staff/Admin cấp trước migration RBAC đã mất hiệu lực (migration tăng `session_version`).
- Ma trận quyền review được bằng cách đọc `@Authorize` ở controller và enum `Permission`, không phải bằng danh sách vai trò.
- Chưa có Quyền `OPERATIONS_*`: route Tồn kho hiện dùng `CATALOG_PRODUCT_VIEW`/`CATALOG_PRODUCT_MANAGE`. Route vận hành mới thêm Quyền riêng khi cần.
