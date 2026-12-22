---
status: done
pr: #342
blocked-by:
  - 53-staff-cod-order-operations
  - 101-back-office-customers
---

# Ghi lịch sử truy cập dữ liệu cá nhân

## Yêu cầu

**Nguồn:** US-1102, CMP-07, Ticket 36.

**Vì sao chặn bởi 53, không phải 33:** chi tiết Đơn hàng back-office, nơi ghi log truy cập, do Ticket [53](./53-staff-cod-order-operations.md) làm; Ticket [33](../todo/33-staff-order-operations.md) chỉ thêm Bàn giao GHN và các bước sau. Chi tiết và tìm Khách hàng theo số điện thoại do Ticket [101](./101-back-office-customers.md) làm.

- [x] Ghi Staff, thời điểm và đối tượng dữ liệu khi mở chi tiết Khách hàng, mở chi tiết Đơn hàng hoặc tìm theo số điện thoại.
- [x] Không ghi khi chỉ mở danh sách đơn hoặc tìm theo email.
- [x] Tìm theo số điện thoại chỉ lưu HMAC, không lưu số điện thoại thô.
- [x] Log chi tiết Khách hàng trỏ đến Tài khoản; log chi tiết Đơn hàng trỏ đến đơn và Tài khoản đã đặt nếu có.
- [x] Admin đọc và lọc được lịch sử truy cập; quyền xem log không làm lộ dữ liệu ngoài phạm vi được phép.
- [x] Kiểm thử các điểm ghi log, các trường hợp không ghi và không mất log khi ghi bất đồng bộ.

## Kết quả

- PR #342. Bảng `data_access_logs` (migration `20261222150000_data_access_logs`, enum `DataAccessAction`) ghi qua Port dùng chung `DataAccessLog` ở `src/infrastructure/data-access-log/`, như `AuditLog`, nên `user-profile` và `checkout` không phụ thuộc `administration`.
- Điểm ghi: chi tiết Khách hàng (`VIEW_CUSTOMER`), chi tiết Đơn (`VIEW_ORDER`, `subject_user_id` = chủ đơn, `null` với đơn lịch sử), `q` là SĐT ở `GET /admin/customers` và `GET /admin/orders` (`SEARCH_BY_PHONE`). Ghi cho mọi người dùng back-office, cả Admin. Không ghi: danh sách, Mã đơn, email, khoá/mở khoá, chuyển trạng thái đơn.
- SĐT chỉ lưu HMAC-SHA256 (bỏ khoảng trắng và `-`), khoá env bắt buộc mới `PII_HMAC_SECRET` (≥ 32 ký tự). `ip_hmac` luôn `null`.
- Ghi đồng bộ trước khi trả (người dùng chốt thay cho ghi bất đồng bộ của yêu cầu gốc): ghi lỗi thì request lỗi, nên không lượt xem nào mất log.
- `GET /admin/data-access-logs`: lọc người xem, loại, Khách hàng, đơn, khoảng thời gian; mới nhất trước; không trả HMAC; đọc không ghi. Quyền `ADMINISTRATION_DATA_ACCESS_LOG_VIEW` chỉ Admin.
- Kiểm tra: `npm test` 999/999, `npm run test:e2e` 628 đạt / 2 skip; TC-DAL-001..012 ở `test/admin/administration/data-access-logs.e2e-spec.ts`.
