---
status: done
pr: #365
blocked-by:
  - 27-inventory-availability
  - 32-ghn-fulfillment
  - 128-ghn-status-reconciliation
  - 94-two-fixed-roles
  - 41-migrate-inventory
  - 52-after-delivery-rules-design
  - 53-staff-cod-order-operations
---

# Nghiệp vụ Staff xử lý đơn

## Yêu cầu

**What to build:** Staff xử lý Cờ, huỷ đơn gặp sự cố vận chuyển, và hoàn tất đơn đã giao. Danh sách, chi tiết, xác nhận, đóng gói và huỷ đơn COD trước Bàn giao đã làm ở [53-staff-cod-order-operations](53-staff-cod-order-operations.md).

**Blocked by:** 27-inventory-availability, 32-ghn-fulfillment, 128-ghn-status-reconciliation, 94-two-fixed-roles, 41-migrate-inventory, 52-after-delivery-rules-design, 53-staff-cod-order-operations

> Sửa 2026-12-23 ([map COD](../../initiatives/five-day-cod-slice/map.md), quyết định 17): mục Staff huỷ đơn đã thanh toán online tạo yêu cầu Hoàn tiền (US-604 AC2) chuyển sang [Ticket 106](../todo/106-buyer-cancellation-online.md), vì cần thanh toán online của Ticket 29.
>
> Sửa 2026-12-24 (người dùng chốt khi giao [Ticket 32](32-ghn-fulfillment.md)): bàn giao cho GHN, xoá Hàng chờ xuất khi Vận đơn tạo xong và từ chối T9 khi Vận đơn đang tạo chuyển sang 32. Vận đơn sự cố (cho T14) đến từ [Ticket 128](128-ghn-status-reconciliation.md).

- [x] Danh sách đơn lọc thêm theo từng loại Cờ; Staff gỡ Cờ khi xử lý xong (US-601 AC2).
- [x] Mọi thao tác mới ghi audit với người thực hiện và giá trị trước/sau.
- [x] Huỷ vận đơn gặp sự cố xác nhận hàng chưa rời kho hay mất/hư. Đơn COD bị huỷ khi Đang giao (T14) gọi `payments.cancelCodReceivable` của Ticket 126 trong cùng giao dịch; đơn online ở T14 thuộc Ticket 106.
- [x] Đơn đã giao chuyển Hoàn tất sau 7 ngày chỉ khi không còn Đổi trả mở; thời điểm chốt ghi Doanh thu. (Guard Đổi trả mở chuyển sang [Ticket 34](34-returns-refunds.md): chưa có bảng `returns` nên chưa thể có Đổi trả.)
- [x] Chi tiết đơn COD back-office có `previousReturnedToSenderCount`: số đơn khác ở `RETURNED_TO_SENDER` cùng SĐT liên hệ hiện tại, đếm bằng partial index `(contact_phone) WHERE status = 'RETURNED_TO_SENDER'`; không chặn xác nhận (US-602 AC3, BR-ORD-11, [ordering.md](../../../../canonical/architecture/modules/ordering.md) mục 5.5).
- [x] `PATCH /admin/orders/:id/contact` sửa họ tên, SĐT, địa chỉ chi tiết khi đơn ở `PLACED`/`CONFIRMED`/`PACKING` và `fulfillment.hasShipmentInProgress` là `false`; ngoài điều kiện đó trả 409 và không đổi gì; tỉnh/thành, phường/xã, dòng, tiền không có trong DTO (US-610 AC1–AC2, BR-ORD-10, [ordering.md](../../../../canonical/architecture/modules/ordering.md) mục 5.4).
- [x] Đơn đặt bằng số A, Staff sửa sang số B: lượt dùng Voucher vẫn đếm theo số A (US-610 AC4, BR-VCH-07). Tra cứu đơn bằng Mã đơn + số điện thoại (US-610 AC3) đã bỏ theo [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md).
- [x] Mỗi lần sửa ghi một dòng `audit_logs` `order.contact-update` với giá trị cũ và mới của trường đổi (US-610 AC5).

## Kế hoạch

Spec và plan: [.delivery/tickets/33-staff-order-operations/](../../../../../.delivery/tickets/33-staff-order-operations/33-staff-order-operations-spec.md).

- Cờ: query `flag` ở danh sách, `openFlags` ở chi tiết, `POST /admin/orders/:id/flags/:flagId/resolve`.
- T14 (đơn COD): route huỷ nhận `goods`, chỉ khi có Cờ sự cố còn mở; worker huỷ Vận đơn ở GHN qua outbox `ordering.order-cancelled`.
- T13: job worker mỗi giờ, ghi `orders.completed_at`. Guard "không còn Đổi trả mở" vào [Ticket 34](34-returns-refunds.md) cùng bảng `returns`: trước đó chưa có Đổi trả nào.
- `PATCH /admin/orders/:id/contact`; partial index cho `previousReturnedToSenderCount`.

## Kết quả

- PR #365. Danh sách đơn lọc theo `flag`; chi tiết có `openFlags`; gỡ Cờ giữ người và lúc gỡ, gỡ lần hai trả 409 `flag_already_resolved`.
- T14 cho đơn COD: cần Cờ sự cố còn mở, lý do và `goods` (`NOT_LEFT_WAREHOUSE`/`LOST_OR_DAMAGED`, lưu ở `orders.goods_at_cancel`). Huỷ Khoản thu COD, không cộng tồn, không trả lượt Voucher, tự gỡ Cờ. GHN đã báo giao hoặc hoàn mà worker chưa áp dụng thì 409.
- Worker huỷ Vận đơn ở GHN sau T14 (outbox `ordering.order-cancelled`); GHN không cho huỷ thì đơn có Cờ mới (`details.reason = ghn_cancel_refused`).
- T13: job `checkout.complete-delivered-orders` mỗi giờ, ghi `orders.completed_at`. Guard "không còn Đổi trả mở" đã thêm ở [Ticket 34](34-returns-refunds.md).
- `PATCH /admin/orders/:id/contact` nhận `contactName`, `contactPhone`, `shippingAddress`; 409 `contact_not_editable` hoặc `shipment_in_progress`.
- `previousReturnedToSenderCount` đếm bằng SQL có hằng trạng thái, vì câu lệnh của Prisma không dùng được partial index.
- Chưa gọi GHN thật: chờ nghiệm thu sandbox. T14 của đơn online: Ticket 106.
- Kiểm tra: unit 1562/1562; e2e 790/790, 1 skip có sẵn (TC-SOPS-001..018 của Ticket).
