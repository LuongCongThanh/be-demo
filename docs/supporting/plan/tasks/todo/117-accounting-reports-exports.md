---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 29-online-payment
  - 33-staff-order-operations
  - 34-returns-refunds
---

# Báo cáo doanh thu và xuất dữ liệu kế toán

## Yêu cầu

**Nguồn:** US-1003, CMP-05.3, Ticket 36.

- [ ] Báo cáo Doanh thu theo ngày/tháng, ghi theo ngày Hoàn tất; chỉ tính đơn Hoàn tất, tách tiền hàng và Phí ship, trừ Hoàn tiền Đổi trả đúng quy tắc.
- [ ] Hiển thị riêng số liệu tạm cho đơn Đã giao nhưng chưa Hoàn tất.
- [ ] Admin xuất danh sách đơn đã thu tiền theo ngày để gửi kế toán; không tích hợp hoá đơn điện tử.
- [ ] Lưu ảnh chụp `invoice_info` tuỳ chọn theo đơn: tên công ty, MST, địa chỉ công ty và email nhận hoá đơn. Đơn không yêu cầu hoá đơn để trống.
- [ ] Xuất `invoice_info` cùng payment/order reference, thời điểm và số tiền đã thu. Không ẩn danh dữ liệu kế toán phải giữ theo CMP-05.3.
- [ ] Kiểm thử quy tắc doanh thu, hoàn tiền một phần/thu tiền hai lần, đơn chưa Hoàn tất và dữ liệu xuất.
