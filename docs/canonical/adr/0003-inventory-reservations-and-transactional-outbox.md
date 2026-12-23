---
status: accepted
date: 2026-09-17
implementation: partial
supersedes: []
superseded-by: []
---

# Dùng Giữ hàng tường minh và transactional outbox

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Đơn **thanh toán online** tạo một Giữ hàng có thời hạn **15 phút** dưới dạng bản ghi `inventory_reservations` trong PostgreSQL; link thanh toán hết hạn ở phút thứ 10 và không tạo link mới từ phút thứ 7 (BR-INV-05). Đơn **COD** không tạo Giữ hàng mà trừ Tồn kho ngay (BR-INV-04, xem [ADR 0010](./0010-stock-decremented-at-order-awaiting-dispatch.md)). Số lượng bán được = Tồn kho − tổng Giữ hàng còn hiệu lực (BR-INV-02).

Domain event (đơn đã đặt, đã thanh toán, đã huỷ…) được ghi vào bảng outbox trong **cùng transaction** với thay đổi Order và Tồn kho; worker đọc outbox để gửi email, tạo Vận đơn GHN, v.v.

## Các phương án đã cân nhắc

Chỉ cập nhật bộ đếm `reserved_quantity` (không kiểm chứng được Giữ hàng nào hết hạn lúc nào, khó phục hồi khi worker chết), và publish thẳng lên BullMQ sau commit (mất event nếu process chết giữa commit và publish; biến Redis thành nguồn dữ liệu chính).

## Hệ quả

Thêm bảng và worker; job huỷ đơn `PENDING_PAYMENT` quá 15 phút chạy mỗi phút (`business/05-order-lifecycle.md` §5). Cuộc đua giữa thanh toán thành công và hết hạn được giải bằng một chuyển trạng thái atomic có điều kiện trên Giữ hàng — chỉ một bên thắng; tiền về sau khi thua xử lý theo BR-PAY-05.

## Trạng thái triển khai

- Đã có: đơn COD trừ Tồn kho ngay, không tạo Giữ hàng (`PlaceCodOrderService`, ADR 0010).
- Đã có ([Ticket 88](../../supporting/plan/tasks/done/88-inventory-reservation-rows.md)): bảng `inventory_reservations` (trạng thái `ACTIVE`/`CONVERTED`/`RELEASED`/`EXPIRED`, partial UK một dòng `ACTIVE` mỗi đơn × Biến thể); bộ đếm `inventory.reserved_quantity` và `inventory_movements.before_reserved`/`after_reserved` đã bỏ. Số lượng bán được = Tồn kho − tổng Giữ hàng `ACTIVE` có `expires_at > clock_timestamp()`. `InventoryService.reserve`, `convertReservations`, `releaseReservations` chạy trong giao dịch của caller; chuyển đổi và hết hạn cùng lúc chỉ một bên thắng nhờ điều kiện `status = 'ACTIVE'`.
- Chưa có: caller tạo Giữ hàng 15 phút cho đơn online và job huỷ đơn `PENDING_PAYMENT` quá hạn ([Ticket 29](../../supporting/plan/tasks/todo/29-online-payment/spec.md)).
- Đã có ([Ticket 125](../../supporting/plan/tasks/todo/125-transactional-outbox.md)): bảng `outbox_events`, port `Outbox` ghi trong giao dịch của caller, dispatcher BullMQ trong tiến trình worker riêng `src/worker.ts`. Chưa có nghiệp vụ nào phát sự kiện (Ticket 32, 35, 29).
