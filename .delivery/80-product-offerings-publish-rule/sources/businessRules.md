# Snapshot có phạm vi: 04-business-rules.md (mục 1 Sản phẩm và Danh mục)

Giữ: tiêu đề bảng và BR-CAT-01, 02, 04, 05, 06, 08, 12, 13, 20 (+.1-.5), 21, 22, 27, 28 (+.1-.4), 29 (+.1-.4). Bỏ phần còn lại.

| Mã          | Quy tắc                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-CAT-01 | Mỗi Sản phẩm bật **ít nhất một Phương thức bán**: Hàng có sẵn, May đo hoặc cả hai (BR-CAT-20). Khi mua Hàng có sẵn, Người mua luôn mua Biến thể, không mua Sản phẩm. May đo không mua qua web: Người mua gửi Yêu cầu tư vấn, đặt cọc và thanh toán tại cửa hàng. |
| BR-CAT-02 | Biến thể chỉ có ở Phương thức bán Hàng có sẵn. Biến thể là tổ hợp duy nhất của **size × màu** trong một Sản phẩm. Không có hai Biến thể trùng size và màu. Mọi Biến thể có đủ size và màu; Sản phẩm không có size dùng size `FREESIZE`. |
| BR-CAT-04 | Giá bán đặt ở cấp **Biến thể**. Giá là số nguyên VND, lớn hơn 0. May đo không có giá bán, chỉ có Giá từ (BR-CAT-21). |
| BR-CAT-05 | Ảnh gắn theo **màu** của Sản phẩm: mọi size cùng màu dùng chung bộ ảnh. Ảnh không gắn màu là ảnh chung của Sản phẩm, hiện với mọi màu và với May đo. Ảnh theo Vải thuộc Vải (BR-CAT-24), không thuộc Sản phẩm. |
| BR-CAT-06 | Cân nặng (gram) nhập ở cấp **Sản phẩm**, cần có để Hàng có sẵn hợp lệ khi đăng bán; bản Nháp được bổ sung sau (BR-CAT-28). Hai loại không cần cân nặng: Sản phẩm chỉ có May đo, và Bộ vest (phí ship lấy cân nặng của từng món, BR-CAT-26). |
| BR-CAT-08 | Sản phẩm `active` bật Hàng có sẵn mà mọi Biến thể đều hết hàng vẫn hiển thị, kèm nhãn "Hết hàng" cho Hàng có sẵn, và không thêm vào Giỏ hàng được. Nếu Sản phẩm cũng bật May đo, nó vẫn nhận Yêu cầu tư vấn. |
| BR-CAT-12 | Sắp xếp **bán chạy** theo tổng số lượng trong Dòng đơn hàng của các đơn đã vào Chờ xác nhận, chưa bị huỷ và không Hoàn hàng, trong 30 ngày gần nhất, tính theo Sản phẩm. Số liệu cập nhật mỗi đêm, không cần thời gian thực. |
| BR-CAT-13 | MVP tìm kiếm theo **chuỗi con liên tiếp trong tên Sản phẩm**, không phân biệt hoa thường và dấu tiếng Việt. Bỏ khoảng trắng đầu/cuối từ khoá; từ khoá rỗng được coi là không lọc tìm kiếm. Không sửa lỗi gõ, đảo thứ tự từ hoặc tìm gần đúng. Tìm kiếm chỉ lọc kết quả, vẫn kết hợp với các bộ lọc và cách sắp xếp của US-102. |
| BR-CAT-20 | **Phương thức bán** của Sản phẩm. Gồm BR-CAT-20.1 tới 20.5. |
| BR-CAT-20.1 | Sản phẩm có hai Phương thức bán là Hàng có sẵn và May đo, mỗi cái chỉ bật hoặc tắt. Vòng đời vẫn là trạng thái Sản phẩm (BR-CAT-07). |
| BR-CAT-20.2 | Hàng có sẵn hợp lệ khi có ít nhất một Biến thể `active` và có cân nặng (BR-CAT-06); Sản phẩm có Loại trang phục (trừ Bộ vest) cần có Phom (BR-CAT-22). Bộ vest theo BR-CAT-26. |
| BR-CAT-20.3 | May đo hợp lệ khi có Giá từ và ít nhất một Vải đang hiện (BR-CAT-25). |
| BR-CAT-20.4 | Sản phẩm chỉ được chuyển sang hoặc giữ `active` khi có ít nhất một Phương thức bán bật và hợp lệ. |
| BR-CAT-20.5 | Nếu một thao tác làm Sản phẩm mất điều kiện BR-CAT-20.4, hệ thống từ chối thao tác đó, kể cả khi gọi API trực tiếp. Muốn tắt mọi Phương thức bán thì chuyển Sản phẩm sang `archived` trước. |
| BR-CAT-21 | **Giá từ** của May đo là số nguyên VND, lớn hơn 0, cần có để May đo hợp lệ; bản Nháp được bổ sung sau (BR-CAT-28). Giá từ chỉ để hiển thị: không vào Giỏ hàng, Đơn hàng, Voucher hay Giá khuyến mãi. Web không hiện phụ phí theo tuỳ chọn; giá chính xác báo khi tư vấn. |
| BR-CAT-22 | **Loại trang phục** là một trong Áo vest, Quần âu, Gile, Sơ mi, Bộ vest, hoặc để trống cho Sản phẩm khác. Hàng có sẵn của Sản phẩm có Loại trang phục (trừ Bộ vest) cần đúng một **Phom**: Ôm, Vừa hoặc Rộng để hợp lệ; bản Nháp được bổ sung sau (BR-CAT-28). Mỗi Phom là một Sản phẩm riêng. Với May đo, Người mua chọn Phom. |
| BR-CAT-27 | Trên storefront, Sản phẩm chỉ có May đo hiện trong danh sách, tìm kiếm và sắp xếp bán chạy, nhưng bị loại khi lọc theo size hoặc màu của Biến thể. Lọc và sắp xếp theo giá dùng Giá từ cho Sản phẩm chỉ có May đo, và Giá áp dụng cho Sản phẩm có Hàng có sẵn. |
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
