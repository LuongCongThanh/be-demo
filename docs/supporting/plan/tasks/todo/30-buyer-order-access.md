---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 37-customer-identity-profile
---

# Khách hàng xem lịch sử và chi tiết đơn

## Yêu cầu

**What to build:** Khách hàng đã đăng nhập xem được lịch sử đơn và chi tiết đơn của chính mình, không xem được đơn của người khác.

**Blocked by:** 28-cod-checkout, 37-customer-identity-profile

> Ghi chú 2026-12-09: [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản, nên Ticket này bỏ phiên 30 phút sau khi đặt, tra cứu bằng Mã đơn + số điện thoại, giới hạn tra cứu theo IP và gắn đơn vãng lai theo email (BR-ORD-08). Vì vậy không còn phụ thuộc 103 và 98. Xem [map lát cắt COD](../../initiatives/five-day-cod-slice/map.md), quyết định 10.

- [ ] Khách hàng xem lịch sử đơn của mình, có phân trang.
- [ ] Khách hàng xem chi tiết đơn và Dòng đơn theo bản chụp lúc đặt; thay đổi catalog sau đó không đổi bản ghi đã mua.
- [ ] Đơn của Tài khoản khác trả `404`, không lộ việc đơn đó có tồn tại.
