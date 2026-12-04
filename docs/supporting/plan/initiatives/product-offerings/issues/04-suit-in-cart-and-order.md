Type: grilling
Status: open
Blocked by: 03

## Question

Bộ vest Hàng có sẵn được biểu diễn thế nào trong Giỏ hàng, Tính thử và Đơn hàng?

- Hiện `CartItem` chỉ có `variantId`, unique `[cartId, variantId]`; Người mua luôn mua Biến thể (BR-CAT-01). Bộ vest gồm nhiều Biến thể thành phần, size từng món độc lập (D5).
- Chọn giữa: một dòng Bộ vest có các dòng con, nhiều dòng Biến thể có nhóm chung, hay cách khác. Áp dụng cùng cách cho Dòng đơn hàng.
- Snapshot giá (`priceSnapshot`) theo từng món hay theo cả Bộ vest; khi một món đổi giá hoặc hết hàng thì Giỏ hàng xử lý ra sao.
- Có giảm giá Bộ vest so với mua lẻ không (D5 nói giá bằng tổng giá Biến thể).
- Quyết định này khó đảo ngược: kết quả cần một ADR (ticket 12).
