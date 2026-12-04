Type: grilling
Status: resolved
Blocked by: 03, 04, 09

## Question

Thay đổi Contract và migration dữ liệu cũ được làm thế nào?

- Bỏ "mỗi Sản phẩm có ít nhất một Biến thể" và thêm Phương thức bán có phải Breaking Change không (Breaking Change tăng minor theo `docs/agents/workspace.md`). Có giữ tương thích cho consumer hiện tại không.
- Sản phẩm cũ được kiểm kê và phân loại thế nào; không suy đoán loại trang phục hay Phom từ tên, không âm thầm hạ trạng thái Sản phẩm đang bán. Ai xác nhận các bản ghi chưa rõ.
- Chia Ticket thế nào để Backend phát hành Contract Version trước khi CMS và Storefront tích hợp.

## Answer

Coi là Breaking Change (tăng minor), không giữ trường cũ để tương thích. Migration bật Hàng có sẵn cho mọi Sản phẩm hiện có, để trống Loại trang phục và Phom, không suy đoán từ tên, không đổi trạng thái Sản phẩm nào; Admin phân loại mẫu vest qua CMS sau. Ticket Backend:

1. Loại trang phục, Phom, luật Giới tính.
2. Phương thức bán và điều kiện đăng bán, cân nặng, ảnh, response (Breaking Change). Chờ 1.
3. Bảng số đo. Chờ 1.
4. Vải, Kiểu ve, Kiểu cổ, danh sách Vải của mẫu. Chờ 2.
5. Bộ vest. Chờ 2.
6. API danh sách Storefront theo ticket 09. Chờ 2.
7. Gắn mẫu và tuỳ chọn vào Yêu cầu tư vấn. Chờ 4 và map `consultation-request` của workspace.

Mỗi PR merge vào `dev` tự phát hành một Contract Version.
