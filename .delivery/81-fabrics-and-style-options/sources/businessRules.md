| BR-CAT-05 | Ảnh gắn theo **màu** của Sản phẩm: mọi size cùng màu dùng chung bộ ảnh. Ảnh không gắn màu là ảnh chung của Sản phẩm, hiện với mọi màu và với May đo. Ảnh theo Vải thuộc Vải (BR-CAT-24), không thuộc Sản phẩm. |
| BR-CAT-11 | Size và màu của Biến thể được chọn từ **danh sách size** và **bảng màu** dùng chung do Admin quản lý. Size có thứ tự hiển thị; màu có mã, tên và mã hex. Size hoặc màu đã có Biến thể dùng chỉ được ẩn, không được xoá. Bộ lọc trên storefront lọc theo mã size và mã màu. |
| BR-CAT-20 | **Phương thức bán** của Sản phẩm. Gồm BR-CAT-20.1 tới 20.5. |
| BR-CAT-20.1 | Sản phẩm có hai Phương thức bán là Hàng có sẵn và May đo, mỗi cái chỉ bật hoặc tắt. Vòng đời vẫn là trạng thái Sản phẩm (BR-CAT-07). |
| BR-CAT-20.2 | Hàng có sẵn hợp lệ khi có ít nhất một Biến thể `active` và có cân nặng (BR-CAT-06); Sản phẩm có Loại trang phục (trừ Bộ vest) cần có Phom (BR-CAT-22). Bộ vest theo BR-CAT-26. |
| BR-CAT-20.3 | May đo hợp lệ khi có Giá từ và ít nhất một Vải đang hiện (BR-CAT-25). |
| BR-CAT-20.4 | Sản phẩm chỉ được chuyển sang hoặc giữ `active` khi có ít nhất một Phương thức bán bật và hợp lệ. |
| BR-CAT-20.5 | Nếu một thao tác làm Sản phẩm mất điều kiện BR-CAT-20.4, hệ thống từ chối thao tác đó, kể cả khi gọi API trực tiếp. Muốn tắt mọi Phương thức bán thì chuyển Sản phẩm sang `archived` trước. |
| BR-CAT-24 | **Vải**. Gồm BR-CAT-24.1 tới 24.5. |
| BR-CAT-24.1 | Vải có thành phần, cấp Super (với len), trọng lượng (g/m), hoa văn, mùa, nhãn nguồn ("Có tại tiệm" hoặc "Đặt từ nhà cung cấp"), một màu trong bảng màu (BR-CAT-11) và ảnh. |
| BR-CAT-24.2 | Storefront lọc được Vải theo mùa, hoa văn và màu. |
| BR-CAT-24.3 | Vải chỉ hiện hoặc ẩn. Vải ẩn không hiện trên web và không chọn được mới; nơi đã tham chiếu Vải đó giữ nguyên. |
| BR-CAT-24.4 | Vải đã được dùng không xoá cứng được. |
| BR-CAT-24.5 | Hệ thống không lưu số mét còn lại hay định mức vải. Hết vải thì cửa hàng gọi Người mua đề xuất vải thay thế khi tư vấn. |
| BR-CAT-25 | **Tuỳ chọn May đo trên web**. Gồm BR-CAT-25.1 tới 25.6. |
| BR-CAT-25.1 | Áo vest và Bộ vest có tuỳ chọn Vải & màu, Phom, Kiểu ve; Sơ mi có Vải & màu, Phom, Kiểu cổ; Quần âu và Gile có Vải & màu, Phom. Các chi tiết khác, ví dụ số nút, túi, lót, ly quần, cổ tay, chốt khi tư vấn. |
| BR-CAT-25.2 | Mỗi Sản phẩm bật May đo có danh sách Vải chọn được. |
| BR-CAT-25.3 | Kiểu ve dùng chung cho mọi Áo vest và Bộ vest May đo; Kiểu cổ dùng chung cho mọi Sơ mi May đo. |
| BR-CAT-25.4 | Admin quản lý Kiểu ve và Kiểu cổ. Mỗi kiểu có ảnh người mẫu mặc kiểu đó và chỉ hiện hoặc ẩn. |
| BR-CAT-25.5 | Hệ thống không chặn kết hợp tuỳ chọn nào; thợ loại kết hợp không may được khi tư vấn. |
| BR-CAT-25.6 | Bộ vest May đo dùng một Vải cho cả bộ. |
| BR-CAT-28 | **Lưu Sản phẩm Nháp.** Gồm BR-CAT-28.1 tới 28.4. |
| BR-CAT-28.1 | Admin tạo bản Nháp với tên, Danh mục, Giới tính, Loại trang phục nếu có và ít nhất một Phương thức bán được chọn. Mô tả được bổ sung sau. Sản phẩm có Loại trang phục chỉ nhận Nam hoặc Nữ (BR-CAT-14). |
| BR-CAT-28.2 | Bản Nháp được thiếu cân nặng, Phom, Giá từ, Vải, Biến thể, ảnh và liên kết các món của Bộ vest. Admin bổ sung trước khi đăng bán; lưu Nháp không bắt buộc có Phương thức bán hợp lệ. |
| BR-CAT-28.3 | Cho phép thiếu dữ liệu không có nghĩa chấp nhận dữ liệu sai: giá trị đã nhập vẫn phải đúng định dạng, miền giá trị, tính duy nhất và quan hệ tham chiếu tương ứng. |
| BR-CAT-28.4 | Khi đăng bán, hệ thống kiểm lại điều kiện Phương thức bán hợp lệ (BR-CAT-20) và ảnh (BR-CAT-29). Hết tồn kho không chặn đăng bán (BR-CAT-08). |
| BR-CAT-29 | **Ảnh khi đăng bán và bán lại mẫu.** Gồm BR-CAT-29.1 tới 29.4. |
| BR-CAT-29.1 | Khi chuyển từ `draft` hoặc `archived` sang `active`, Sản phẩm phải có **ít nhất 3 ảnh khác nhau đã gắn với chính Sản phẩm đó**. Áp dụng cùng một mức cho Sản phẩm mới và cũ, Hàng có sẵn, May đo và Bộ vest. |
| BR-CAT-29.2 | Đếm ảnh chung và ảnh theo màu của Sản phẩm; ảnh Vải hoặc ảnh món thành phần không thay thế ảnh Sản phẩm. MVP chưa bắt buộc mỗi màu phải có riêng 3 ảnh. |
| BR-CAT-29.3 | Giữ ảnh cũ gắn với mẫu khi ngừng bán để có thể dùng lại lúc bán lại mẫu vest. Ngừng bán hoặc mở bán lại không gỡ hay xoá ảnh cũ, không bắt tải lại bộ ảnh đã có; ảnh cũ vẫn được tính vào mức tối thiểu. |
| BR-CAT-29.4 | Sản phẩm cũ thiếu 3 ảnh được giữ trạng thái trong lúc rà soát và bổ sung đủ ảnh **trước khi áp dụng quy tắc mới**; không tự ngừng bán hàng loạt trong migration. Sau khi áp dụng, mọi lần đăng bán hoặc mở bán lại đều kiểm mức 3 ảnh. |
