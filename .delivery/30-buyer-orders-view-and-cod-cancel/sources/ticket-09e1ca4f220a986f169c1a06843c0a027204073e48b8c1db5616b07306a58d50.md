---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 37-customer-identity-profile
  - 51-order-stock-movements-and-inventory-history
---

# Khách hàng xem đơn và huỷ đơn COD

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 31 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 30 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**What to build:** Khách hàng đã đăng nhập xem được lịch sử đơn và chi tiết đơn của chính mình, không xem được đơn của người khác.

**Blocked by:** 28-cod-checkout, 37-customer-identity-profile

> Ghi chú 2026-12-09: [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản, nên Ticket này bỏ phiên 30 phút sau khi đặt, tra cứu bằng Mã đơn + số điện thoại, giới hạn tra cứu theo IP và gắn đơn vãng lai theo email (BR-ORD-08). Vì vậy không còn phụ thuộc 103 và 98. Xem [map lát cắt COD](../../initiatives/five-day-cod-slice/map.md), quyết định 10.

- [ ] Khách hàng xem lịch sử đơn của mình, có phân trang.
- [ ] Khách hàng xem chi tiết đơn và Dòng đơn theo bản chụp lúc đặt; thay đổi catalog sau đó không đổi bản ghi đã mua.
- [ ] Đơn của Tài khoản khác trả `404`, không lộ việc đơn đó có tồn tại.

### Phần gộp từ Ticket 31: Huỷ đơn COD của Khách hàng và hoàn nghĩa vụ

**What to build:** Khách hàng huỷ đơn COD hợp lệ trước Đang đóng gói, đồng thời trả Hàng chờ xuất về Tồn kho và trả lượt Voucher.

**Blocked by:** 28-cod-checkout, 51-order-stock-movements-and-inventory-history

> Ghi chú 2026-12-09: phần huỷ đơn online (Hoàn tiền, `PENDING_PAYMENT`, cạnh tranh với thanh toán) tách sang [Ticket 106](106-buyer-cancellation-online.md), để Ticket này không phải chờ [29](29-online-payment/spec.md). Xem [map lát cắt COD](../../initiatives/five-day-cod-slice/map.md), quyết định 10.

- [ ] Chỉ cho huỷ trước Đang đóng gói; huỷ chỉ thành công khi chuyển trạng thái hợp lệ.
- [ ] Huỷ đơn COD huỷ khoản thu COD, trả Hàng chờ xuất về Tồn kho kèm movement và trả lượt Voucher còn hiệu lực (thêm `releaseUsage` cho Voucher).
- [ ] Khách hàng chỉ huỷ được đơn của chính mình.
- [ ] Huỷ lặp lại hoặc đồng thời trên cùng đơn không chuyển trạng thái hai lần, không trả tồn hay lượt Voucher hai lần.
