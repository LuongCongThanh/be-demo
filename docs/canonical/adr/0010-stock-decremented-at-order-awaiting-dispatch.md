---
status: accepted
date: 2026-11-05
implementation: partial
supersedes: []
superseded-by: []
---

# Trừ Tồn kho khi đơn được xác lập, theo dõi phần đã bán là Hàng chờ xuất

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Tồn kho bị trừ ngay khi đơn được xác lập — lúc đặt đơn COD thành công (BR-INV-04), hoặc lúc đơn online thanh toán thành công và Giữ hàng được chuyển đổi (BR-INV-05) — không phải lúc Bàn giao cho GHN. Phần đã trừ nhưng chưa Bàn giao được theo dõi theo Mã đơn là **Hàng chờ xuất**, xoá khi Vận đơn tạo xong (BR-INV-10). Do đó: Hàng trên kệ = Tồn kho + Hàng chờ xuất; Kiểm kê so số đếm với tổng này (BR-INV-12); huỷ trước Đang giao trả Hàng chờ xuất về Tồn kho (BR-INV-07).

## Các phương án đã cân nhắc

Trừ Tồn kho lúc Bàn giao và để đơn đã xác lập là một loại Giữ hàng không hết hạn — khiến "Giữ hàng" mang hai nghĩa (có hạn / vô hạn), và Số lượng bán được phụ thuộc vào trạng thái Vận đơn.

## Hệ quả

Cần bảng Hàng chờ xuất (theo đơn × Biến thể) và sổ biến động Tồn kho (BR-INV-09); mọi chuyển đổi Giữ hàng → trừ Tồn kho → Hàng chờ xuất nằm trong một transaction.

## Trạng thái triển khai

- Đã có: đặt đơn COD trừ Tồn kho và ghi `awaiting_dispatch_items` trong cùng transaction (`InventoryService.commitStockForOrder`); Kiểm kê so số đếm với Tồn kho + Hàng chờ xuất (`inventory_stock_counts.awaiting_at_count`).
- Đã có thêm: mỗi lần trừ kho cho đơn ghi một movement `SALE` gắn đơn ([Ticket 51](../../supporting/plan/tasks/done/51-order-stock-movements-and-inventory-history.md)).
- Chưa có: chuyển Giữ hàng thành trừ Tồn kho khi đơn online thanh toán ([Ticket 29](../../supporting/plan/tasks/todo/29-online-payment/spec.md)); trả Hàng chờ xuất khi huỷ đơn online ([Ticket 106](../../supporting/plan/tasks/todo/106-buyer-cancellation-online.md); huỷ đơn COD của Khách hàng đã có từ [Ticket 30](../../supporting/plan/tasks/done/30-buyer-orders-view-and-cod-cancel.md), của Staff từ [Ticket 53](../../supporting/plan/tasks/done/53-staff-cod-order-operations.md)). Xoá Hàng chờ xuất khi Vận đơn tạo xong đã có từ [Ticket 32](../../supporting/plan/tasks/done/32-ghn-fulfillment.md).
