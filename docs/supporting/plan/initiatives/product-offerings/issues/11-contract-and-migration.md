Type: grilling
Status: open
Blocked by: 03, 04, 09

## Question

Thay đổi Contract và migration dữ liệu cũ được làm thế nào?

- Bỏ "mỗi Sản phẩm có ít nhất một Biến thể" và thêm Phương thức bán có phải Breaking Change không (Breaking Change tăng minor theo `docs/agents/workspace.md`). Có giữ tương thích cho consumer hiện tại không.
- Sản phẩm cũ được kiểm kê và phân loại thế nào; không suy đoán loại trang phục hay Phom từ tên, không âm thầm hạ trạng thái Sản phẩm đang bán. Ai xác nhận các bản ghi chưa rõ.
- Chia Ticket thế nào để Backend phát hành Contract Version trước khi CMS và Storefront tích hợp.
