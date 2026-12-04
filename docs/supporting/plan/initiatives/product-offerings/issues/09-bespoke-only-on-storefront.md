Type: grilling
Status: resolved
Blocked by: 03

## Question

Sản phẩm chỉ có May đo xuất hiện thế nào trong API danh sách của Storefront?

- Có hiện trong danh sách, bộ lọc (size, màu, giá), tìm kiếm (BR-CAT-13) và sắp xếp bán chạy (BR-CAT-12) không. Lọc giá dùng "Giá từ" hay loại ra.
- Response của Sản phẩm cho Người mua biểu diễn hai Phương thức bán thế nào.

## Answer

Sản phẩm chỉ có May đo hiện trong danh sách, tìm kiếm, bán chạy; bị loại khi lọc size hoặc màu; lọc và sắp xếp giá dùng Giá từ. Response có hai khối `readyToWear` (khoảng giá, còn hàng) và `bespoke` (`priceFrom`) (BR-CAT-27, US-101 AC4, US-102 AC6).
