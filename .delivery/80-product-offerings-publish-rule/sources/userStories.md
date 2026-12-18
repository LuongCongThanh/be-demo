# Snapshot có phạm vi: 03-user-stories.md

Giữ: US-101 AC4, US-102 AC6 (phần gộp Ticket 84), US-802 AC1-AC8, US-803 AC1-AC5. Bỏ phần còn lại.

### US-101 · Xem danh sách Sản phẩm theo danh mục · P1

**Là** Người mua, **tôi muốn** xem Sản phẩm theo danh mục **để** tìm món mình cần.

- AC1: Cho trước danh mục "Áo thun" có 30 Sản phẩm `active`, khi Người mua mở danh mục, thì thấy danh sách có phân trang, mỗi Sản phẩm hiện ảnh, tên, Giá áp dụng thấp nhất trong các Biến thể (BR-PRC-03) và Giá bán nếu đang có Giá khuyến mãi.
- AC2: Sản phẩm `draft` hoặc `archived` không xuất hiện (BR-CAT-07).
- AC3: Sản phẩm hết hàng mọi Biến thể vẫn hiện, kèm nhãn "Hết hàng" (BR-CAT-08).
- AC4: Sản phẩm chỉ có May đo hiện "Giá từ" thay cho Giá áp dụng (BR-CAT-21, BR-CAT-27).

### US-102 · Lọc và sắp xếp · P1

**Là** Người mua, **tôi muốn** lọc theo giới tính, size, màu, khoảng giá và sắp xếp **để** thu hẹp kết quả.

- AC1: Khi chọn size M và màu Trắng, thì chỉ hiện Sản phẩm có **ít nhất một Biến thể** size M màu Trắng còn hàng. Size và màu lọc theo mã trong danh sách size và bảng màu dùng chung (BR-CAT-11).
- AC2: Sắp xếp được theo: mới nhất, giá tăng dần, giá giảm dần, bán chạy (BR-CAT-12).
- AC3: Lọc theo giá dùng Giá áp dụng (đã tính Giá khuyến mãi).
- AC4: Bộ lọc size chỉ hiện các size có trong kết quả hiện tại, theo thứ tự hiển thị của danh sách size.
- AC5: Lọc theo giới tính Nam hoặc Nữ hiện cả Sản phẩm Unisex (BR-CAT-14).
- AC6: Lọc size hoặc màu loại Sản phẩm chỉ có May đo; lọc và sắp xếp theo giá dùng Giá từ cho chúng (BR-CAT-27).

### US-802 · Tạo Sản phẩm và Biến thể · P1

- AC1: Nhập tên, mô tả (tiếng Việt), danh mục, Giới tính. Cân nặng cần cho Hàng có sẵn hợp lệ, trừ Bộ vest; bản Nháp được bổ sung sau (BR-CAT-06, BR-CAT-14, BR-CAT-28).
- AC2: Chọn size và màu từ danh sách size và bảng màu dùng chung (BR-CAT-11) thì hệ thống sinh ma trận Biến thể; Admin nhập SKU và giá cho từng Biến thể. Chỉ áp dụng với Hàng có sẵn, trừ Bộ vest liên kết các món (BR-CAT-26). Sản phẩm không có size dùng size `FREESIZE` (BR-CAT-02).
- AC3: SKU trùng thì báo lỗi (BR-CAT-03).
- AC4: Upload ảnh theo màu hoặc ảnh chung không gắn màu (BR-CAT-05).
- AC5: Chọn Loại trang phục; Sản phẩm có Loại trang phục chỉ nhận Giới tính Nam hoặc Nữ. Hàng có sẵn của Sản phẩm có Loại trang phục (trừ Bộ vest) cần Phom để hợp lệ; bản Nháp được bổ sung sau (BR-CAT-14, BR-CAT-22, BR-CAT-28).
- AC6: Bật hoặc tắt Hàng có sẵn và May đo; hoàn thiện Giá từ và danh sách Vải để May đo hợp lệ. Bản Nháp được bổ sung sau (BR-CAT-20, BR-CAT-21, BR-CAT-25, BR-CAT-28).
- AC7: Cho trước tên, Danh mục, Giới tính, Loại trang phục nếu có và ít nhất một Phương thức bán được chọn, khi Admin lưu Nháp dù chưa có cân nặng, Phom, Giá từ, Vải, Biến thể, ảnh hoặc đủ liên kết Bộ vest, thì lưu thành công ở `draft` và không hiện trên storefront (BR-CAT-28).
- AC8: Giá trị đã nhập vẫn phải hợp lệ: cân nặng âm, Phom ngoài danh sách, Giá từ không dương hoặc liên kết không đúng loại/Giới tính đều bị từ chối, dù đang lưu Nháp (BR-CAT-28.3).

### US-803 · Đăng bán và ngừng bán · P1

- AC1: Chuyển Sản phẩm `draft` → `active` → `archived`. Sản phẩm đã có đơn không xoá được (BR-CAT-09).
- AC2: Đăng hoặc giữ `active` khi không còn Phương thức bán nào bật và hợp lệ thì báo lỗi, kể cả khi gọi API trực tiếp (BR-CAT-20).
- AC3: Chuyển `draft` hoặc `archived` sang `active` khi có dưới 3 ảnh Sản phẩm khác nhau thì bị từ chối, dù đã có Phương thức bán hợp lệ; có ít nhất 3 ảnh chung hoặc theo màu thì đạt điều kiện ảnh. Áp dụng cho Sản phẩm mới và cũ; không bắt riêng 3 ảnh cho mỗi màu, ảnh Vải hoặc món thành phần không thay thế ảnh Sản phẩm (BR-CAT-29.1, BR-CAT-29.2).
- AC4: Ngừng bán rồi mở bán lại giữ ảnh cũ gắn với mẫu, không gỡ/xoá hay yêu cầu tải lại; các ảnh này được dùng lại và tính vào mức tối thiểu (BR-CAT-29.3).
- AC5: Trước khi áp dụng quy tắc mới, rà soát và bổ sung ảnh cho Sản phẩm cũ chưa đủ 3 ảnh; giữ trạng thái trong lúc rà soát, không tự ngừng bán hàng loạt trong migration (BR-CAT-29.4).

### US-804 · Đặt Giá khuyến mãi · P1
