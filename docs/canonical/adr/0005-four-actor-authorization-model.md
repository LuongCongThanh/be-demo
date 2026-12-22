---
status: accepted
date: 2026-11-05
implementation: done
supersedes: []
superseded-by: [0021, 0027]
---

# Phân quyền theo bốn vai trò: guest, customer, staff, admin

## Bối cảnh

Thay thế mô hình cũ `CUSTOMER`/`ORDER_STAFF`/`STORE_MANAGER`/`MASTER_ADMIN`.

## Quyết định

Vai trò theo `business/02-actors-permissions.md`: `GUEST` (không có Tài khoản, nhận diện bằng cookie giỏ và số điện thoại), `CUSTOMER`, `STAFF`, `ADMIN`. (Ghi chú 2026-12-07: Ticket 66 đã đổi cookie giỏ sang header `X-Cart-Session`.) (Ghi chú 2026-12-09: [ADR 0027](./0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản: không còn vai trò `GUEST`; người chưa đăng nhập chỉ xem Sản phẩm.) Tài khoản nội bộ có đúng một vai trò `STAFF` hoặc `ADMIN`; (Ghi chú 2026-12-07: theo [ADR 0021](./0021-rbac-permissions-per-route.md), loại tài khoản `STAFF`/`ADMIN` vẫn là một, nhưng một Tài khoản nội bộ có thể có nhiều Vai trò.) `ADMIN` có mọi quyền của `STAFF`; Tài khoản nội bộ không mua hàng và bị từ chối đăng nhập storefront. Chỉ có **một** endpoint đăng nhập email/mật khẩu chung cho mọi Tài khoản, trả về `role`; storefront/back-office tự từ chối vai trò sai kênh (lỗi chung), còn chốt chặn thật ở server là `@Roles` trên từng route (giỏ hàng/đặt đơn chỉ `CUSTOMER`, `/admin/*` chỉ `STAFF`/`ADMIN`). (Ghi chú 2026-12-07: Thay bởi [ADR 0021](./0021-rbac-permissions-per-route.md): route back-office khai `@Authorize(Permission…)`, route chỉ cho Khách hàng khai `@AuthorizeAccountType('CUSTOMER')`, không có `@Roles`.) Mỗi route khai báo tường minh danh sách vai trò được phép — không suy từ cây phân cấp — để ma trận quyền review được.

## Các phương án đã cân nhắc

- Tách endpoint login theo kênh, hoặc client gửi `channel` + claim `aud` — thêm phức tạp mà không thêm bảo vệ, vì quyền đã được chặn theo route.
- Tách nhiều vai trò back-office (order staff, store manager, kế toán) — business chưa cần ở MVP; kế toán nhận file xuất từ Admin.

## Hệ quả

Vô hiệu hoá Tài khoản Staff phải làm mất hiệu lực mọi phiên ngay (mỗi request kiểm tra phiên còn hiệu lực, không chỉ dựa vào access token chưa hết hạn); mọi thao tác ghi back-office được ghi audit (ai, lúc nào, trước/sau).

## Trạng thái triển khai

- Đã có: một endpoint `POST /auth/login` cho mọi Tài khoản. Mỗi request so `sessionVersion` và `role` trong token với DB (`identity/auth/presentation/jwt.strategy.ts`), nên vô hiệu hoá Tài khoản làm mất hiệu lực phiên ngay.
- Đã thay: phần chặn quyền theo route bằng `@Roles` được thay bởi [ADR 0021](./0021-rbac-permissions-per-route.md) (RBAC, Ticket 15–17). Bốn actor, một endpoint đăng nhập, mất hiệu lực phiên và audit vẫn theo ADR này.
- Đã có (Ticket [89](../../supporting/plan/tasks/done/89-back-office-audit-and-settings.md)): audit cho mọi thao tác ghi back-office. Ngoài `identity` (`access`, `internal-account`), mọi route ghi của Catalog (Danh mục, Ngôn ngữ, Sản phẩm, Biến thể, ảnh, size, màu, Vải, Style option, Size chart, Bộ vest), Giá khuyến mãi, Voucher và Cấu hình vận hành ghi một dòng `audit_logs` trong cùng transaction với `before`/`after` chỉ gồm trường đổi; yêu cầu bị từ chối không ghi. `entity_id` là `text` để ghi được locale và key cấu hình. Admin đọc qua `GET /admin/audit-logs`. Tồn kho: người dùng chốt ngày 2026-12-07 rằng sổ biến động `inventory_movements` (người thao tác, lý do, số trước/sau, thời điểm) là audit của Tồn kho, không ghi thêm `audit_logs`.
