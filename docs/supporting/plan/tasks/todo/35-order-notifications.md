---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 32-ghn-fulfillment
  - 128-ghn-status-reconciliation
  - 34-returns-refunds
  - 125-transactional-outbox
---

# Thông báo Email theo vòng đời đơn

## Yêu cầu

**What to build:** Buyer nhận Email giao dịch chính xác và theo ngôn ngữ ở mỗi cột mốc đặt đơn, vận chuyển, huỷ và hoàn tiền.

**Blocked by:** 28-cod-checkout, 32-ghn-fulfillment, 128-ghn-status-reconciliation, 34-returns-refunds, 125-transactional-outbox

> Sửa 2026-12-23 ([map COD](../../initiatives/five-day-cod-slice/map.md), quyết định 17 và 18): bỏ phụ thuộc 29. Ba mục cần sự kiện của thanh toán online (email thanh toán thành công, không gửi email cho đơn online chưa thanh toán, email khoản thanh toán bất ngờ) chuyển sang [Ticket 29](29-online-payment/issues/README.md) phần 02; Ticket phát sự kiện thì nối email. Ticket này dựng luồng gửi email qua outbox của Ticket 125.

- [ ] Gửi email đặt đơn COD, huỷ, đang giao, đã giao và khi Hoàn tiền được ghi nhận.
- [ ] Phát `refunds.refund-requested` và `refunds.refund-recorded` (04-data-flows §10) cùng consumer: Ticket 34 chưa phát vì worker coi sự kiện chưa có consumer là lỗi.
- [ ] Ngôn ngữ email theo Khách hàng đã chọn hoặc locale lúc checkout; tên Sản phẩm trong email giữ tiếng Việt.
- [ ] Delivery qua outbox sau commit và consumer có thể chạy lại mà không gửi trùng.
- [ ] Theo chính sách đã chốt tại [business/06-compliance.md mục 5](../../../../canonical/business/06-compliance.md) và [modules/notifications.md mục 10.2](../../../../canonical/architecture/modules/notifications.md), sau 90 ngày kể từ trạng thái cuối phải đặt `recipient` và `amount` của EmailLog thành `null` nhưng giữ bản ghi để thống kê (xoá outbox event `done` sau 90 ngày thuộc Ticket 125). Thời hạn này chỉ áp dụng cho EmailLog/outbox, không quyết định thời hạn lưu `raw_payload`, `creation_input` hay địa chỉ đơn hàng đang chờ xác minh trước go-live.
