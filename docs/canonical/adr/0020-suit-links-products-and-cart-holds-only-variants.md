# Bộ vest là Sản phẩm liên kết các món; Giỏ hàng và Đơn hàng chỉ có Biến thể

Bộ vest là một Sản phẩm có Loại trang phục Bộ vest, không có Biến thể riêng. Hàng có sẵn của nó liên kết một Áo vest, một Quần âu và tối đa một Gile; May đo của nó có Giá từ cho cả bộ (BR-CAT-26). Khi Người mua thêm Bộ vest Hàng có sẵn vào Giỏ hàng, mỗi món thành một dòng Biến thể bình thường. Giỏ hàng, Tính thử và Đơn hàng không biết đến Bộ vest. Điều này đúng vì giá Bộ vest bằng tổng giá các món, không có giảm giá theo bộ, và từng món vẫn bán riêng được.

## Considered Options

- **Dòng Bộ vest có dòng con trong Giỏ hàng và Đơn hàng**: giữ được nhóm khi xem lại đơn, nhưng phải sửa Giỏ hàng, Tính thử, Đơn hàng, Tồn kho, Đổi trả và Hoàn tiền cho một loại dòng mới, trong khi không có luật giá hay tồn kho nào cần nhóm đó.
- **Bộ vest là nhóm riêng, không phải Sản phẩm**: tránh thêm Loại trang phục, nhưng phải dựng riêng trang chi tiết, ảnh, trạng thái và Phương thức bán mà Sản phẩm đã có.

## Consequences

- Tồn kho, Đổi trả và Hoàn tiền của Bộ vest theo luật hiện có của từng Biến thể (BR-INV, BR-REF); đổi trả một món lẻ là chuyện bình thường.
- Đơn hàng không ghi lại rằng các dòng từng là một Bộ vest. Nếu sau này cần giảm giá theo bộ hoặc báo cáo bán theo bộ, phải mở lại quyết định này hoặc dùng Voucher.
- Việc các món cùng vải ở Hàng có sẵn do Admin bảo đảm khi liên kết; Sản phẩm Hàng có sẵn chưa gắn Vải.
