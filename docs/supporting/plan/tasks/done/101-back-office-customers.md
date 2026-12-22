---
status: done
pr: #285
blocked-by: [94-two-fixed-roles, 96-shared-email-tokens-and-set-password, 97-staff-invitations, 104-legacy-auth-data-conversion]
---

# List, view and lock customer accounts in the back office

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Ma trận Quyền cho Quản lý shop và Admin xem và khoá Tài khoản Khách hàng, nhưng chưa có API. Nghiệp vụ: US-1301, US-1302, [business/08](../../../../canonical/business/08-customer-account.md). API: [architecture/modules/user-profile.md §4.6](../../../../canonical/architecture/modules/user-profile.md#46-back-office-quản-lý-shop-và-admin-khách-hàng-4). Luồng khoá: [business/08 §4.1](../../../../canonical/business/08-customer-account.md#41-khoá-và-mở-khoá-tài-khoản-khách-hàng-us-1302).

**Phạm vi.**

- [x] Hai Quyền mới `ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW` (danh sách, chi tiết) và `ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE` (khoá, mở khoá), có ở cả `STAFF` và `ADMIN` (hằng số của Ticket 94).
- [x] `GET /admin/customers`: phân trang, `q` khớp email (không phân biệt hoa thường) hoặc số điện thoại, lọc `status`. Tìm theo số điện thoại để lại một điểm gọi ghi lịch sử truy cập (CMP-07). Mỗi dòng: `id`, `email`, `fullName`, `phone`, `status`, `createdAt`.
- [x] `GET /admin/customers/:id`: thêm cách đăng nhập (`hasPassword`, `googleLinked`) và lý do, người, thời điểm của lần khoá gần nhất. Không trả danh sách đơn (xem Ngoài phạm vi). Không trả sổ địa chỉ. `:id` không phải Khách hàng: `404`.
- [x] `POST /admin/customers/:id/disable` `{ reason }` (bắt buộc, trim, không rỗng). Chỉ từ `PENDING` hoặc `ACTIVE`. Gọi `AuthService.disableAccount` của Ticket 97 (một transaction: `DISABLED`, `session_version += 1`, thu hồi refresh token và mọi token email còn hạn, ghi một Lần khoá có `reason`), và ghi audit trong cùng giao dịch do `user-profile` mở. Không gửi thư.
- [x] `POST /admin/customers/:id/enable`: chỉ từ `DISABLED`. Có mật khẩu hoặc `google_subject` thì `ACTIVE`, không thì `PENDING`. Ghi audit.
- [x] `hasPassword` phản ánh có hash được lưu; không suy đoán Google cũ chưa từng đặt mật khẩu (Ticket 104). Lần khoá gần nhất đọc từ bảng Lần khoá của Ticket 97 qua `AuthService`, không đọc ngược từ audit log.
- [x] Sai trạng thái nguồn: `409`.
- [x] Test e2e: Quản lý shop và Admin đều làm được, Khách hàng `403`; khoá làm access token cũ `401` và refresh `401`; Tài khoản bị khoá đăng nhập mật khẩu và Google nhận lỗi chung, quên mật khẩu không gửi thư; mở khoá hai nhánh; thiếu `reason` `400`; rollback khi ghi audit lỗi; khoá đồng thời với kích hoạt bằng link, Google hoặc refresh không để lại phiên hợp lệ sau khi khoá hoàn tất.

**Ngoài phạm vi.**

- Ghi lịch sử truy cập khi mở chi tiết và khi tìm theo số điện thoại (CMP-07, US-1301 AC4): Ticket [116](../todo/116-personal-data-access-logs.md). Ticket này để lại một điểm gọi rõ ràng trong handler chi tiết và handler danh sách.
- Trạng thái Đã ẩn danh và `409` tương ứng: Ticket [114](../todo/114-data-erasure-requests.md).
- Danh sách đơn đã gắn với Khách hàng: CMS gọi `GET /admin/orders?customerId=…` của Ticket [53](53-staff-cod-order-operations.md). `user-profile` không gọi `ordering`/`checkout`, vì sơ đồ đích đã có chiều `ordering → user-profile` ([01-system.md §8](../../../../canonical/architecture/01-system.md#8-quy-tắc-phụ-thuộc)); gọi ngược sẽ tạo vòng.
- Màn hình CMS (CMS Ticket 16).

**Thứ tự merge và phát hành.** Theo loạt Auth trong [README](../../README.md#thứ-tự-thực-hiện).

**Tiêu chí hoàn tất.**

- [x] OpenAPI có 4 route mới (không breaking).
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

Hiện thực trên nhánh `feature/101-back-office-customers`, ngày 2026-12-15. Hồ sơ giao: `.delivery/tickets/101-back-office-customers/` (spec, plan, report) và `.delivery/evidence/101-back-office-customers/`.

- **Quyền:** `ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW` và `_MANAGE` cho `STAFF` (ADMIN có mọi Quyền); tên ghi vào business/02 §3.2.
- **Danh sách:** `q` chỉ gồm số, `+`, khoảng trắng, `-` thì tìm số điện thoại; còn lại tìm email chứa `q`, không phân biệt hoa thường; `%`/`_` khớp nguyên văn. Mới nhất trước, lọc một `status`. Chỉ Tài khoản `CUSTOMER`.
- **Chi tiết:** thêm `hasPassword`, `googleLinked`, `lastDisablement { reason, disabledAt, disabledBy: { id, email } }` đọc qua `AuthService.lastDisablementOf`; vẫn trả sau khi mở khoá, `null` khi chưa từng khoá. Id không phải Khách hàng: `404`.
- **Khoá / mở khoá:** khoá dòng `users`, kiểm trạng thái nguồn (`409`), gọi `AuthService`, ghi audit `customer.disable`/`customer.enable` trong cùng transaction; trả `200` kèm chi tiết. `reason` bắt buộc, trim, tối đa 500 ký tự.
- **Điểm gọi CMP-07 cho Ticket 116:** port `PersonalDataAccessLog` (adapter no-op), gọi khi tìm theo số điện thoại và khi mở chi tiết; khoá/mở khoá không gọi. Ticket [116](./116-personal-data-access-logs.md) thay adapter no-op bằng bản ghi `data_access_logs`.
- **Kiểm tra:** `npm run lint`, `typecheck`, `npm test` 852/852, `npm run test:e2e` 411 đạt / 6 skip. Race ở `test/system/customer-account-race.e2e-spec.ts`. OpenAPI thêm 4 route, không breaking.
