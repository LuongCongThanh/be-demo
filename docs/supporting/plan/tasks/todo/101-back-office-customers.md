---
status: todo
pr:
blocked-by: [94-two-fixed-roles, 96-link-activation-and-set-password]
---

# List, view and lock customer accounts in the back office

Cross-repo blocked by: —

Work Item: `P2-IDN-BE-101` trong Phase 2.

## Yêu cầu

**Vấn đề.** Ma trận Quyền cho Quản lý shop và Admin xem và khoá Tài khoản Khách hàng, nhưng chưa có API. Nghiệp vụ: US-1301, US-1302, [business/08](../../../../canonical/business/08-customer-account.md). API: [architecture/modules/identity.md §4.6](../../../../canonical/architecture/modules/identity.md#46-back-office-quản-lý-shop-và-admin-khách-hàng-4). Luồng khoá: [architecture/05-auth-security.md §10.4](../../../../canonical/architecture/05-auth-security.md#104-khoá-tài-khoản-khách-hàng-us-1302).

**Phạm vi.**

- [ ] Hai Quyền mới, ví dụ `CUSTOMER_VIEW` và `CUSTOMER_DISABLE`, có ở cả `STAFF` và `ADMIN` (hằng số của Ticket 94).
- [ ] `GET /admin/customers`: phân trang, `q` khớp email (không phân biệt hoa thường) hoặc số điện thoại, lọc `status`. Tìm theo số điện thoại để lại một điểm gọi ghi lịch sử truy cập (CMP-07). Mỗi dòng: `id`, `email`, `fullName`, `phone`, `status`, `createdAt`.
- [ ] `GET /admin/customers/:id`: thêm cách đăng nhập (`hasPassword`, `googleLinked`), danh sách đơn đã gắn (Mã đơn, ngày đặt, trạng thái, Tổng tiền đơn) qua service public của `ordering`/`checkout`, và lý do, người, thời điểm của lần khoá gần nhất. Không trả sổ địa chỉ. `:id` không phải Khách hàng: `404`.
- [ ] `POST /admin/customers/:id/disable` `{ reason }` (bắt buộc, trim, không rỗng). Chỉ từ `PENDING` hoặc `ACTIVE`. Một transaction: `DISABLED`, `session_version += 1`, thu hồi refresh token và mọi token email còn hạn, ghi audit có `reason`. Không gửi thư.
- [ ] `POST /admin/customers/:id/enable`: chỉ từ `DISABLED`. Có mật khẩu hoặc `google_subject` thì `ACTIVE`, không thì `PENDING`. Ghi audit.
- [ ] Lần khoá gần nhất đọc được từ audit hoặc một bảng riêng; ghi lựa chọn vào Kết quả.
- [ ] Sai trạng thái nguồn: `409`.
- [ ] Test e2e: Quản lý shop và Admin đều làm được, Khách hàng `403`; khoá làm access token cũ `401` và refresh `401`; Tài khoản bị khoá đăng nhập mật khẩu và Google nhận lỗi chung, quên mật khẩu không gửi thư; mở khoá hai nhánh; thiếu `reason` `400`.

**Ngoài phạm vi.**

- Ghi lịch sử truy cập khi mở chi tiết và khi tìm theo số điện thoại (CMP-07, US-1301 AC4): Ticket [36](./36-compliance-operations-reporting/spec.md). Ticket này để lại một điểm gọi rõ ràng trong handler chi tiết và handler danh sách.
- Trạng thái Đã ẩn danh và `409` tương ứng: Ticket 36.
- Màn hình CMS (CMS Ticket 16).

**Tiêu chí hoàn tất.**

- [ ] OpenAPI có 4 route mới (không breaking).
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
