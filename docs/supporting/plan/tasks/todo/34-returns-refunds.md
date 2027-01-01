---
status: todo
pr:
blocked-by:
  - 33-staff-order-operations
  - 52-after-delivery-rules-design
  - 126-cod-receivables
---

# Hoàn hàng, Đổi trả và Hoàn tiền

## Yêu cầu

**What to build:** Staff có thể xử lý hàng hoàn về, Đổi trả theo từng dòng và ghi nhận Hoàn tiền thủ công mà không vượt số tiền đã nhận hoặc nhập kho trùng.

**Blocked by:** 33-staff-order-operations, 52-after-delivery-rules-design, 126-cod-receivables

> Sửa 2026-12-23 ([map COD](../../initiatives/five-day-cod-slice/map.md), quyết định 17 và 19): bỏ phụ thuộc 29 và giữ nguyên phạm vi. Bảng `payments` đã có từ phần 01 của Ticket 29 (PR #156); nhánh Hoàn tiền cho Thanh toán online được kiểm thử bằng dòng `payments` seed sẵn. Ticket này tạo bảng `refunds`; Khoản thu COD (`cod_collections`) lấy từ Ticket 126.

Thiết kế: [refunds-returns.md](../../../../canonical/architecture/modules/refunds-returns.md), [11-database.md mục 4.8](../../../../canonical/architecture/11-database.md#48-refunds-returns).

- [ ] Chỉ tạo Đổi trả cho đơn Đã giao trong 7×24 giờ, tính tới lúc server nhận yêu cầu của Staff (`requested_at` do server đặt, không nhận từ request) (BR-RET-01). Đơn chưa giao, quá hạn hoặc không còn dòng đủ điều kiện bị từ chối, không tạo yêu cầu rỗng.
- [ ] Mỗi yêu cầu có `reason` bắt buộc `defective`/`wrong_item`/`changed_mind` (BR-RET-10). Dòng giảm trên 50% theo `(list_price − unit_price) × 2 > list_price` không được chọn khi `reason = changed_mind`, được chọn với hai lý do còn lại (BR-RET-03, ADR 0017).
- [ ] `PATCH /admin/returns/:id/reason` sửa lý do khi `recorded`/`received`; sửa sang `changed_mind` khi yêu cầu có dòng giảm trên 50% trả 409; mỗi lần sửa ghi `audit_logs` `return.reason-update` cũ/mới. Không có cột ai chịu phí ship gửi trả: suy ra từ lý do, phí xử lý ngoài hệ thống và không cộng vào Hoàn tiền (BR-RET-06).
- [ ] Yêu cầu Đổi trả có vòng đời riêng `recorded → received → accepted | rejected`, không đổi trạng thái Order; không bỏ qua bước nhận hàng hoặc chuyển trạng thái ngược.
- [ ] Khi nhận hàng hoàn, ghi nhận việc nhận về riêng; sau đó Staff quyết định theo từng dòng: số lượng chấp nhận không vượt số lượng gửi trả và phải chọn nhập lại Tồn kho hoặc không nhập lại (hàng lỗi/hư).
- [ ] Nhánh chấp nhận một phần chỉ nhập kho số lượng được chấp nhận có chọn nhập lại; phần từ chối không nhập kho và phải được gửi lại Buyer theo quy trình Staff, chi phí do Buyer chịu.
- [ ] Nếu không có dòng nào được chấp nhận, yêu cầu kết thúc ở Từ chối, không tạo Hoàn tiền. Nếu có dòng được chấp nhận, tiền hoàn đề xuất dùng phần Buyer thực trả sau phân bổ Voucher, làm tròn lũy kế và không dùng Giá áp dụng hiện tại.
- [ ] Nếu số hoàn sau phân bổ/làm tròn bằng 0, vẫn xử lý quyết định nhập kho nhưng không tạo Hoàn tiền 0đ; nếu lớn hơn 0, yêu cầu vẫn đang mở cho tới khi Staff ghi nhận Hoàn tiền.
- [ ] Ghi nhận Hoàn tiền thủ công yêu cầu giao dịch và ngày hoàn; tổng Hoàn tiền cho một Thanh toán không vượt số thực nhận. Ghi nhận trùng không tạo thêm movement hoặc Hoàn tiền.
- [ ] Hoàn tiền đơn COD Đổi trả: `record` nhận `bankTransferRef` và `receivingAccountLast4` (đúng 4 chữ số), không nhận và không lưu số tài khoản đầy đủ; CHECK của `refunds` bắt hai cột này khi `refunded` với `cod_collection_id`. Tổng hoàn COD không vượt `cod_collections.amount`. Đơn COD huỷ trước khi giao không tạo Hoàn tiền (US-605 AC2, BR-REF-04, ADR 0018).
- [ ] "Đổi" size/màu không tạo đơn thay thế: Staff ghi nhận Đổi trả, Người mua tự đặt đơn mới (BR-RET-05, US-606).
- [ ] Đơn `DELIVERED` không sang `COMPLETED` khi còn Đổi trả đang mở, kể cả đã quá 7 ngày: thêm guard `refunds-returns.hasOpen` vào `OrderCompletionService.complete` của [Ticket 33](../done/33-staff-order-operations.md) (T13, business/05 §4.4). Ticket 33 làm T13 khi chưa có bảng `returns`, nên guard phải vào cùng PR với route tạo Đổi trả.
- [ ] Danh sách chờ nhập lại Kho gồm đơn T14 có `orders.goods_at_cancel = NOT_LEFT_WAREHOUSE` (US-607 AC2).
