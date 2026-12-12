---
status: todo
pr:
blocked-by:
  - 94-two-fixed-roles
  - 28-cod-checkout
---

# Cấu hình vận hành và lịch sử thay đổi

## Yêu cầu

**Nguồn:** US-1002, business/02 §3.2, Ticket 36.

- [ ] Staff và Admin xem Phí ship dự phòng, Ngưỡng miễn phí ship và Hạn mức COD; chỉ Admin sửa.
- [ ] Mỗi lần sửa cấu hình ghi giá trị trước/sau, người thực hiện và thời điểm; Staff và Admin đọc được lịch sử thay đổi cấu hình.
- [ ] Admin đọc được audit log back-office qua API; thao tác xem không ghi audit.
- [ ] Giá trị mới chỉ áp dụng cho Tính thử tạo sau đó; Tính thử cũ bị lệch theo ADR 0013.
- [ ] Giữ thời gian Giữ hàng và hạn link thanh toán cố định; không đưa thông tin doanh nghiệp hoặc chính sách tĩnh vào Settings.
- [ ] Cập nhật quyền, API, audit và test cho các vai trò được phép.
