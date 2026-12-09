---
status: todo
pr:
blocked-by: [94-two-fixed-roles, 96-link-activation-and-set-password, 97-staff-invitations, 104-legacy-auth-data-conversion]
---

# List, view and lock customer accounts in the back office

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Ma trận Quyền cho Quản lý shop và Admin xem và khoá Tài khoản Khách hàng, nhưng chưa có API. Nghiệp vụ: US-1301, US-1302, [business/08](../../../../canonical/business/08-customer-account.md). API: [architecture/modules/user-profile.md §4.6](../../../../canonical/architecture/modules/user-profile.md#46-back-office-quản-lý-shop-và-admin-khách-hàng-4). Luồng khoá: [architecture/05-auth-security.md §10.4](../../../../canonical/architecture/05-auth-security.md#104-khoá-tài-khoản-khách-hàng-us-1302).

**Phạm vi.**

- [ ] Hai Quyền mới `ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW` (danh sách, chi tiết) và `ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE` (khoá, mở khoá), có ở cả `STAFF` và `ADMIN` (hằng số của Ticket 94).
- [ ] `GET /admin/customers`: phân trang, `q` khớp email (không phân biệt hoa thường) hoặc số điện thoại, lọc `status`. Tìm theo số điện thoại để lại một điểm gọi ghi lịch sử truy cập (CMP-07). Mỗi dòng: `id`, `email`, `fullName`, `phone`, `status`, `createdAt`.
- [ ] `GET /admin/customers/:id`: thêm cách đăng nhập (`hasPassword`, `googleLinked`) và lý do, người, thời điểm của lần khoá gần nhất. Không trả danh sách đơn (xem Ngoài phạm vi). Không trả sổ địa chỉ. `:id` không phải Khách hàng: `404`.
- [ ] `POST /admin/customers/:id/disable` `{ reason }` (bắt buộc, trim, không rỗng). Chỉ từ `PENDING` hoặc `ACTIVE`. Gọi `AuthService.disableAccount` của Ticket 97 (một transaction: `DISABLED`, `session_version += 1`, thu hồi refresh token và mọi token email còn hạn, ghi một Lần khoá có `reason`), và ghi audit trong cùng giao dịch do `user-profile` mở. Không gửi thư.
- [ ] `POST /admin/customers/:id/enable`: chỉ từ `DISABLED`. Có mật khẩu hoặc `google_subject` thì `ACTIVE`, không thì `PENDING`. Ghi audit.
- [ ] `hasPassword` phản ánh có hash được lưu; không suy đoán Google cũ chưa từng đặt mật khẩu (Ticket 104). Lần khoá gần nhất đọc từ bảng Lần khoá của Ticket 97 qua `AuthService`, không đọc ngược từ audit log.
- [ ] Sai trạng thái nguồn: `409`.
- [ ] Test e2e: Quản lý shop và Admin đều làm được, Khách hàng `403`; khoá làm access token cũ `401` và refresh `401`; Tài khoản bị khoá đăng nhập mật khẩu và Google nhận lỗi chung, quên mật khẩu không gửi thư; mở khoá hai nhánh; thiếu `reason` `400`; rollback khi ghi audit lỗi; khoá đồng thời với kích hoạt bằng link, Google hoặc refresh không để lại phiên hợp lệ sau khi khoá hoàn tất.

**Ngoài phạm vi.**

- Ghi lịch sử truy cập khi mở chi tiết và khi tìm theo số điện thoại (CMP-07, US-1301 AC4): Ticket [36](./36-compliance-operations-reporting/spec.md). Ticket này để lại một điểm gọi rõ ràng trong handler chi tiết và handler danh sách.
- Trạng thái Đã ẩn danh và `409` tương ứng: Ticket 36.
- Danh sách đơn đã gắn với Khách hàng: CMS gọi `GET /admin/orders?customerId=…` của Ticket [53](./53-staff-cod-order-operations/spec.md). `user-profile` không gọi `ordering`/`checkout`, vì sơ đồ đích đã có chiều `ordering → user-profile` ([02-modules.md §3](../../../../canonical/architecture/02-modules.md#3-quy-tắc-phụ-thuộc)); gọi ngược sẽ tạo vòng.
- Màn hình CMS (CMS Ticket 16).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện). Rebase/tạo lại migration chưa phát hành sau ticket đứng trước khi cần; không chạy migration hoặc deploy riêng mỗi PR. Bản triển khai cuối chờ Backend, CMS và Storefront cùng sẵn sàng (ADR 0026).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI có 4 route mới (không breaking).
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
