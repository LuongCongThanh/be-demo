---
status: accepted
date: 2026-12-05
implementation: done
supersedes: []
superseded-by: []
---

# Bộ vest là Sản phẩm liên kết các món; Giỏ hàng và Đơn hàng chỉ có Biến thể

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Bộ vest là một Sản phẩm có Loại trang phục Bộ vest, không có Biến thể riêng. Hàng có sẵn của nó liên kết một Áo vest, một Quần âu và tối đa một Gile; May đo của nó có Giá từ cho cả bộ (BR-CAT-26). Khi Người mua thêm Bộ vest Hàng có sẵn vào Giỏ hàng, mỗi món thành một dòng Biến thể bình thường. Giỏ hàng, Tính thử và Đơn hàng không biết đến Bộ vest. Điều này đúng vì giá Bộ vest bằng tổng giá các món, không có giảm giá theo bộ, và từng món vẫn bán riêng được.

## Các phương án đã cân nhắc

- **Dòng Bộ vest có dòng con trong Giỏ hàng và Đơn hàng**: giữ được nhóm khi xem lại đơn, nhưng phải sửa Giỏ hàng, Tính thử, Đơn hàng, Tồn kho, Đổi trả và Hoàn tiền cho một loại dòng mới, trong khi không có luật giá hay tồn kho nào cần nhóm đó.
- **Bộ vest là nhóm riêng, không phải Sản phẩm**: tránh thêm Loại trang phục, nhưng phải dựng riêng trang chi tiết, ảnh, trạng thái và Phương thức bán mà Sản phẩm đã có.

## Hệ quả

- Tồn kho, Đổi trả và Hoàn tiền của Bộ vest theo luật hiện có của từng Biến thể (BR-INV, BR-REF); đổi trả một món lẻ là chuyện bình thường.
- Đơn hàng không ghi lại rằng các dòng từng là một Bộ vest. Nếu sau này cần giảm giá theo bộ hoặc báo cáo bán theo bộ, phải mở lại quyết định này hoặc dùng Voucher.
- Việc các món cùng vải ở Hàng có sẵn do Admin bảo đảm khi liên kết; Sản phẩm Hàng có sẵn chưa gắn Vải.

## Trạng thái triển khai

- Đã có: Giỏ hàng, Tính thử và Đơn hàng chỉ có dòng Biến thể (`cart_items.variant_id`, `order_items.variant_id`).
- Đã có: Loại trang phục Bộ vest (`GarmentType.SUIT`, [Ticket 79](../../supporting/plan/tasks/done/79-garment-type-fit-gender-size-charts.md)).
- Đã có: liên kết các món của Bộ vest (`suit_components`), điều kiện Hàng có sẵn từ các món và chi tiết công khai trả các món ([Ticket 83](../../supporting/plan/tasks/done/83-suits.md)).
- Đã có: Bộ vest trong danh sách, tìm kiếm Storefront, giá = tổng các món ([Ticket 122](../../supporting/plan/tasks/done/122-storefront-offering-listing.md), PR #325).
