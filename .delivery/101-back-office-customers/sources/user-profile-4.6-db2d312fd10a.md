# Snapshot: docs/canonical/architecture/modules/user-profile.md (§4.6)
### 4.6. Back-office, Quản lý shop và Admin: Khách hàng (4)

Use-case ở [business/08](../../business/08-customer-account.md), US-1301 và US-1302. Thêm route, không phải Breaking Change.

| Method | Path                           | Use-case    | Ghi chú                                                                                                                                                     |
| ------ | ------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/admin/customers`             | US-1301 AC1 | Phân trang; `q` tìm theo email hoặc số điện thoại; lọc `status`. Tìm theo số điện thoại thì ghi lịch sử truy cập (CMP-07, Ticket 116); theo email thì không |
| `GET`  | `/admin/customers/:id`         | US-1301 AC2 | Hồ sơ, Trạng thái, cách đăng nhập, đơn đã gắn, lý do khoá gần nhất. Không trả sổ địa chỉ. Ghi lịch sử truy cập khi có (CMP-07, Ticket 116)                  |
| `POST` | `/admin/customers/:id/disable` | US-1302 AC1 | Body `{ reason }` bắt buộc. Một transaction: Vô hiệu hoá, `session_version += 1`, thu hồi refresh token và token email còn hạn (qua `AuthService`), audit   |
| `POST` | `/admin/customers/:id/enable`  | US-1302 AC5 | Có mật khẩu hoặc `google_subject` thì về Hoạt động, không thì về Chờ kích hoạt. Audit cùng giao dịch                                                        |

Tài khoản Đã ẩn danh: `disable` và `enable` trả `409`. `:id` không phải Khách hàng: `404`.

