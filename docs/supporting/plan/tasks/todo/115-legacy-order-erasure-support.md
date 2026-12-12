---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 33-staff-order-operations
  - 34-returns-refunds
  - 105-remove-guest-checkout
---

# Xác minh và ẩn danh đơn lịch sử chưa gắn Tài khoản

## Yêu cầu

**Nguồn:** US-1101 AC7, CMP-05.7–05.9, Ticket 36.

- [ ] Quản lý shop tiếp nhận yêu cầu qua hỗ trợ; không tạo, gán hoặc liên kết Tài khoản cho Đơn hàng lịch sử.
- [ ] Xác minh từng đơn bằng mã đơn, số điện thoại lúc đặt và ít nhất một chi tiết đơn hàng không công khai. Với hồ sơ đạt, lưu loại kiểm tra, kết quả, người và thời điểm; không lưu giá trị đối chiếu thô.
- [ ] Chỉ hồ sơ đã xác minh được đưa vào phạm vi yêu cầu. Hồ sơ không đạt chỉ tạo audit tổng quát, không lưu dữ liệu đối chiếu; nếu một số đơn không đạt thì tiếp tục xử lý các đơn đạt, còn nếu không có đơn nào đạt thì từ chối yêu cầu, bắt buộc nhập lý do và ghi audit.
- [ ] Một người có cả đơn đã gắn Tài khoản và đơn lịch sử gửi hai yêu cầu riêng. Không gom đơn chỉ dựa trên số điện thoại.
- [ ] Chỉ xử lý các đơn đã xác minh khi mọi đơn trong phạm vi ở trạng thái cuối và không còn Hoàn tiền chờ; ẩn danh theo CMP-05.2–05.5, giữ dữ liệu kế toán.
- [ ] Không giữ mã đơn hoặc dữ liệu kiểm tra của hồ sơ bị loại; chỉ ghi audit tổng quát rằng có hồ sơ bị loại.
- [ ] Kiểm thử phạm vi nhiều đơn, kết quả một phần, không có đơn xác minh được và bảo toàn đơn chưa gắn.
