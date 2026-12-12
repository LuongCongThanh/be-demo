---
status: todo
pr:
blocked-by:
  - 94-two-fixed-roles
  - 28-cod-checkout
  - 89-back-office-audit-logs
---

# Cấu hình vận hành và lịch sử thay đổi

## Yêu cầu

**Nguồn:** US-1002, business/02 §3.2, Ticket 36.

- [ ] Chỉ Admin xem và sửa Phí ship dự phòng, Ngưỡng miễn phí ship và Hạn mức COD, qua Quyền `ADMINISTRATION_SETTINGS_VIEW` và `ADMINISTRATION_SETTINGS_MANAGE` (tên chốt 2026-12-02). Quản lý shop không có hai Quyền này; Quyền tính từ `AccountType` (Ticket [94](../done/94-two-fixed-roles.md)).
- [ ] Mỗi lần sửa cấu hình ghi giá trị trước/sau, người thực hiện và thời điểm; Admin đọc được lịch sử thay đổi cấu hình qua `GET /admin/settings/history`.
- [ ] Admin đọc được audit log back-office qua `GET /admin/audit-logs`; thao tác xem không ghi audit. Phần này Ticket [89](89-back-office-audit-logs.md) giao cho Ticket 36 từ trước khi tách.
- [ ] Ánh xạ phường/xã GHN chỉ Admin sửa, nhưng thuộc Ticket [32](32-ghn-fulfillment.md) (US-1004), không thuộc task này.
- [ ] Giá trị mới chỉ áp dụng cho Tính thử tạo sau đó; Tính thử cũ bị lệch theo ADR 0013.
- [ ] Giữ thời gian Giữ hàng và hạn link thanh toán cố định; không đưa thông tin doanh nghiệp hoặc chính sách tĩnh vào Settings.
- [ ] Cập nhật quyền, API, audit và test cho các vai trò được phép.
