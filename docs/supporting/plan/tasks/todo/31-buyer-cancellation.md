---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 51-order-stock-movements
---

# Huỷ đơn COD của Khách hàng và hoàn nghĩa vụ

## Yêu cầu

**What to build:** Khách hàng huỷ đơn COD hợp lệ trước Đang đóng gói, đồng thời trả Hàng chờ xuất về Tồn kho và trả lượt Voucher.

**Blocked by:** 28-cod-checkout, 51-order-stock-movements

> Ghi chú 2026-12-09: phần huỷ đơn online (Hoàn tiền, `PENDING_PAYMENT`, cạnh tranh với thanh toán) tách sang [Ticket 106](106-buyer-cancellation-online.md), để Ticket này không phải chờ [29](29-online-payment/spec.md). Xem [map lát cắt COD](../../initiatives/five-day-cod-slice/map.md), quyết định 10.

- [ ] Chỉ cho huỷ trước Đang đóng gói; huỷ chỉ thành công khi chuyển trạng thái hợp lệ.
- [ ] Huỷ đơn COD huỷ khoản thu COD, trả Hàng chờ xuất về Tồn kho kèm movement và trả lượt Voucher còn hiệu lực (thêm `releaseUsage` cho Voucher).
- [ ] Khách hàng chỉ huỷ được đơn của chính mình.
- [ ] Huỷ lặp lại hoặc đồng thời trên cùng đơn không chuyển trạng thái hai lần, không trả tồn hay lượt Voucher hai lần.
