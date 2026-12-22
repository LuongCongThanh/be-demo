---
status: todo
pr:
blocked-by:
  - 53-staff-cod-order-operations
  - 101-back-office-customers
---

# Ghi lịch sử truy cập dữ liệu cá nhân

## Yêu cầu

**Nguồn:** US-1102, CMP-07, Ticket 36.

**Vì sao chặn bởi 53, không phải 33:** chi tiết Đơn hàng back-office, nơi ghi log truy cập, do Ticket [53](../done/53-staff-cod-order-operations.md) làm; Ticket [33](33-staff-order-operations.md) chỉ thêm Bàn giao GHN và các bước sau. Chi tiết và tìm Khách hàng theo số điện thoại do Ticket [101](../done/101-back-office-customers.md) làm.

- [ ] Ghi Staff, thời điểm và đối tượng dữ liệu khi mở chi tiết Khách hàng, mở chi tiết Đơn hàng hoặc tìm theo số điện thoại.
- [ ] Không ghi khi chỉ mở danh sách đơn hoặc tìm theo email.
- [ ] Tìm theo số điện thoại chỉ lưu HMAC, không lưu số điện thoại thô.
- [ ] Log chi tiết Khách hàng trỏ đến Tài khoản; log chi tiết Đơn hàng trỏ đến đơn và Tài khoản đã đặt nếu có.
- [ ] Admin đọc và lọc được lịch sử truy cập; quyền xem log không làm lộ dữ liệu ngoài phạm vi được phép.
- [ ] Kiểm thử các điểm ghi log, các trường hợp không ghi và không mất log khi ghi bất đồng bộ.
