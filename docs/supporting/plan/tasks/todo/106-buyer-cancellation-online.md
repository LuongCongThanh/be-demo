---
status: todo
pr:
blocked-by:
  - 29-online-payment
  - 30-buyer-orders-view-and-cod-cancel
---

# Huỷ đơn online (Khách hàng và Staff) và nghĩa vụ hoàn tiền

## Yêu cầu

**Blocked by:** 29-online-payment, 30-buyer-orders-view-and-cod-cancel

**Nguồn:** tách từ [Ticket 30 (gộp 31)](../done/30-buyer-orders-view-and-cod-cancel.md) ngày 2026-12-09 ([map lát cắt COD](../../initiatives/five-day-cod-slice/map.md), quyết định 10). Ticket 31 giữ phần huỷ đơn COD để làm trước, không chờ thanh toán online. Ngày 2026-12-23 nhận thêm mục Staff huỷ đơn đã thanh toán online từ [Ticket 33](../done/33-staff-order-operations.md) (map, quyết định 17).

**What to build:** Khách hàng và Staff huỷ đơn thanh toán online hợp lệ, dùng lại luật huỷ của Ticket 30 và 53 và thêm phần tiền.

- [ ] Khách hàng huỷ đơn online đã thanh toán trả Hàng chờ xuất về Tồn kho (BR-INV-07), trả lượt Voucher (BR-VCH-08), tạo yêu cầu Hoàn tiền toàn bộ Tổng tiền đơn (BR-REF-05) và thông báo cho Khách hàng về nghĩa vụ hoàn.
- [ ] Huỷ đơn `PENDING_PAYMENT` giải phóng Giữ hàng và trả lượt Voucher, không gửi email đặt đơn thành công.
- [ ] Thanh toán và hết hạn chạy cạnh tranh với huỷ vẫn chỉ có một kết quả; tiền về muộn đi nhánh Hoàn tiền, không ghi đè việc huỷ.
- [ ] Staff huỷ đơn đã thanh toán online tạo yêu cầu Hoàn tiền (US-604 AC2).
- [ ] Đơn online đã thanh toán hoàn về người gửi (T12) hoặc bị Staff huỷ khi Đang giao (T14) gọi `refunds-returns.requestFullRefund` ([ordering.md](../../../../canonical/architecture/modules/ordering.md) §3); đơn COD ở T12/T14 chỉ huỷ Khoản thu COD (Ticket 32, 33).
