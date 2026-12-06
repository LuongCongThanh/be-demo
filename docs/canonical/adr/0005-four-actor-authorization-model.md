---
status: accepted
date: 2026-11-05
implementation: partial
supersedes: []
superseded-by: []
---

# Phân quyền theo bốn vai trò: guest, customer, staff, admin

## Bối cảnh

Thay thế mô hình cũ `CUSTOMER`/`ORDER_STAFF`/`STORE_MANAGER`/`MASTER_ADMIN`.

## Quyết định

Vai trò theo `business/02-actors-permissions.md`: `GUEST` (không có Tài khoản, nhận diện bằng cookie giỏ và số điện thoại), `CUSTOMER`, `STAFF`, `ADMIN`. (Ghi chú 2026-12-07: Ticket 66 đã đổi cookie giỏ sang header `X-Cart-Session`.) Tài khoản nội bộ có đúng một vai trò `STAFF` hoặc `ADMIN`; `ADMIN` có mọi quyền của `STAFF`; Tài khoản nội bộ không mua hàng và bị từ chối đăng nhập storefront. Chỉ có **một** endpoint đăng nhập email/mật khẩu chung cho mọi Tài khoản, trả về `role`; storefront/back-office tự từ chối vai trò sai kênh (lỗi chung), còn chốt chặn thật ở server là `@Roles` trên từng route (giỏ hàng/đặt đơn chỉ `CUSTOMER`, `/admin/*` chỉ `STAFF`/`ADMIN`). (Ghi chú 2026-12-07: code chặn bằng `@Authorize(Permission…)` và `@AuthorizeAccountType`, không có `@Roles`; xem `## Trạng thái triển khai`.) Mỗi route khai báo tường minh danh sách vai trò được phép — không suy từ cây phân cấp — để ma trận quyền review được.

## Các phương án đã cân nhắc

- Tách endpoint login theo kênh, hoặc client gửi `channel` + claim `aud` — thêm phức tạp mà không thêm bảo vệ, vì quyền đã được chặn theo route.
- Tách nhiều vai trò back-office (order staff, store manager, kế toán) — business chưa cần ở MVP; kế toán nhận file xuất từ Admin.

## Hệ quả

Vô hiệu hoá Tài khoản Staff phải làm mất hiệu lực mọi phiên ngay (mỗi request kiểm tra phiên còn hiệu lực, không chỉ dựa vào access token chưa hết hạn); mọi thao tác ghi back-office được ghi audit (ai, lúc nào, trước/sau).

## Trạng thái triển khai

- Đã có: một endpoint `POST /auth/login` cho mọi Tài khoản. Mỗi request so `sessionVersion` và `role` trong token với DB (`identity/auth/presentation/jwt.strategy.ts`), nên vô hiệu hoá Tài khoản làm mất hiệu lực phiên ngay.
- Code làm khác: route back-office khai `@Authorize(Permission…)` theo RBAC (bảng `roles`, `role_permissions`, `user_roles`; Ticket 15–17); route chỉ cho Khách hàng dùng `@AuthorizeAccountType('CUSTOMER')`. `Admin` và `Staff` là Vai trò hệ thống, Admin tạo thêm được Vai trò tuỳ biến. Chưa có ADR ghi thay đổi này.
- Chưa có: audit cho mọi thao tác ghi back-office. `audit_logs` hiện chỉ được ghi ở `identity` (`access`, `internal-account`); Catalog, Voucher và Giá khuyến mãi chưa ghi. Chưa có Ticket theo dõi.
