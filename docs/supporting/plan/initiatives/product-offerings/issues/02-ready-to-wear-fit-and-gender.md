Type: grilling
Status: resolved

## Question

Với Hàng có sẵn, Sản phẩm được tách theo Phom như thế nào, và Áo vest, Quần âu, Gile có được để Giới tính Unisex không?

- GLOSSARY của Storefront định nghĩa Phom là lựa chọn của Người mua khi May đo (Ôm, Vừa, Rộng; thợ quyết định số cm). D4 của đề xuất lại dùng Phom để tách Sản phẩm Hàng có sẵn. Chốt: cùng thuật ngữ Phom với cùng ba giá trị, hay một thuộc tính khác.
- BR-CAT-14: Giới tính có Nam, Nữ, Trẻ em, Unisex; lọc Nam hoặc Nữ hiện cả Unisex. Schema có `Product.gender` mặc định `UNISEX`. Chốt có cấm Unisex cho các loại trang phục này không, và loại trang phục lưu thế nào (enum cố định hay danh mục do Admin quản lý).

## Answer

Loại trang phục là danh sách cố định (Áo vest, Quần âu, Gile, Sơ mi, Bộ vest) hoặc để trống, tách khỏi Danh mục. Phom dùng một thuật ngữ với ba giá trị Ôm, Vừa, Rộng; khi bật Hàng có sẵn, Sản phẩm có Loại trang phục (trừ Bộ vest) có đúng một Phom, mỗi Phom một Sản phẩm. Sản phẩm có Loại trang phục chỉ được Giới tính Nam hoặc Nữ. Ghi ở BR-CAT-14, BR-CAT-22.
