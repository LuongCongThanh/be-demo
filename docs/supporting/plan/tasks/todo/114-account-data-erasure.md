---
status: todo
pr:
blocked-by:
  - 98-google-login-links-pending-account
  - 28-cod-checkout
  - 33-staff-order-operations
  - 34-returns-refunds
  - 101-back-office-customers
---

# Xử lý yêu cầu xoá dữ liệu Tài khoản

## Yêu cầu

**Nguồn:** US-1101 AC1–6, CMP-05.1–05.8, Ticket 36.

- [ ] Khách hàng gửi yêu cầu trong Tài khoản; Khách hàng Chờ kích hoạt hoặc Vô hiệu hoá gửi qua hỗ trợ và được Quản lý shop xác minh.
- [ ] Yêu cầu trong Tài khoản áp dụng cho mọi Đơn hàng đã gắn với Tài khoản đó. Đơn lịch sử chưa gắn Tài khoản thuộc task 115 và phải có yêu cầu hỗ trợ riêng.
- [ ] Chỉ bắt đầu khi mọi Đơn hàng liên quan ở trạng thái cuối và không còn Hoàn tiền chờ; chỉ hoàn tất khi mọi bước ẩn danh bắt buộc thành công.
- [ ] Ẩn danh thông tin cá nhân, giữ dữ liệu kế toán theo CMP-05.2–05.6; thu hồi mọi Phiên, chuyển Tài khoản sang `ANONYMIZED` và chỉ giữ hash của email đã chuẩn hoá chữ thường để chặn đăng ký lại (BR-AUTH-09). Tài khoản `PENDING`, `ACTIVE` hoặc `DISABLED` đều ẩn danh được.
- [ ] Đăng ký, gửi lại Link kích hoạt, quên mật khẩu và Google bằng email trùng hash: trả phản hồi chung như BR-AUTH-01, không tạo Tài khoản, không gửi thư. `disable`/`enable` của Ticket 101 với Tài khoản đã ẩn danh trả `409`.
- [ ] Từ chối yêu cầu hỗ trợ không xác minh được người yêu cầu; bắt buộc lưu lý do trên yêu cầu và audit sự kiện.
- [ ] Các bước ẩn danh có thể retry idempotent; lỗi giữ trạng thái Đang xử lý và phát cảnh báo.
- [ ] API theo [modules/administration.md](../../../../canonical/architecture/modules/administration.md#24-api) mục 2.4: `POST /me/data-erasure-requests`; `GET`, `POST /admin/data-erasure-requests` với `{ userId }`; `POST /admin/data-erasure-requests/:id/verify`, `/reject`, `/process`.
- [ ] Sửa [architecture/11-database.md](../../../../canonical/architecture/11-database.md) cho trạng thái `ANONYMIZED` và cột hash email.
- [ ] Cập nhật schema, test và traceability cho trạng thái, lý do từ chối, retry và điều kiện hoàn tất.
