---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 37-customer-identity-profile
  - 103-signup-activation-and-consent
  - 98-google-login-links-pending-account
---

# Tra cứu và xem đơn Buyer

**What to build:** Khách vãng lai và Khách hàng có thể truy cập đúng đơn của mình theo cơ chế xác thực phù hợp mà không làm lộ dữ liệu đơn.

**Blocked by:** 28-cod-checkout, 37-customer-identity-profile, 103-signup-activation-and-consent, 98-google-login-links-pending-account

> Ghi chú 2026-12-09: [ADR 0027](../../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản. Các mục về Khách vãng lai, tra cứu bằng Mã đơn + số điện thoại và gắn đơn theo email không làm nữa; [Ticket 105](../105-remove-guest-checkout.md) thu hẹp Ticket này còn phần Khách hàng xem lịch sử và chi tiết đơn.

- [ ] Ngay sau đặt, Khách vãng lai xem và thao tác đơn trong 30 phút mà không tra cứu lại.
- [ ] Sau cửa sổ vừa đặt, tra cứu đúng Mã đơn + số điện thoại mở phiên truy cập 30 phút; sai tổ hợp trả phản hồi không tiết lộ trường sai.
- [ ] Tra cứu sai giới hạn 10 lần mỗi IP trong 15 phút, sau đó áp dụng throttling.
- [ ] Khách hàng xem lịch sử đơn và chi tiết Dòng đơn theo bản chụp lúc đặt; thay đổi catalog không đổi bản ghi đã mua.
- [ ] Việc gắn đơn Guest vào tài khoản chỉ theo email đã xác thực, không gắn theo số điện thoại.
- [ ] Khi email được xác thực qua email hoặc Google login, gắn các Guest Order đủ điều kiện có cùng email vào tài khoản; không liên kết theo số điện thoại. Không làm sống lại hoặc đổi chủ Order đã gắn với một tài khoản khác (story 39, BR-ORD-08). Từ ADR 0022, "email được xác thực" là lúc Tài khoản được kích hoạt: đặt mật khẩu từ Link kích hoạt (Ticket [103](../103-signup-activation-and-consent.md)) hoặc đăng nhập Google tạo mới hay kích hoạt Tài khoản (Ticket [98](../98-google-login-links-pending-account.md)); hai Ticket đó để sẵn điểm gọi.
