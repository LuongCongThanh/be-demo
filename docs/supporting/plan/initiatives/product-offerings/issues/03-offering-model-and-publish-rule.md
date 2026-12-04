Type: grilling
Status: resolved

## Question

Phương thức bán được mô hình hoá thế nào, và điều kiện đăng bán (D1) thay BR-CAT-01 ra sao?

- Hàng có sẵn và May đo có trạng thái riêng hay dùng chung trạng thái Sản phẩm (BR-CAT-07)? Một Phương thức bán `archived` thì Sản phẩm còn lại phương thức kia có tự ẩn gì không?
- "Giá từ" của May đo lưu ở đâu và quan hệ thế nào với BR-CAT-04 (giá ở cấp Biến thể).
- Hệ quả cho BR-CAT-02 (size × màu chỉ cho Biến thể Hàng có sẵn), BR-CAT-05 (ảnh theo màu khi không có Biến thể), BR-CAT-06 (cân nặng khi chỉ có May đo), BR-CAT-08 (nhãn "Hết hàng"), BR-CAT-09 (không xoá cứng).
- Quyết định này khó đảo ngược: kết quả cần một ADR (viết ở ticket 12).

## Answer

Sản phẩm giữ một vòng đời; Phương thức bán chỉ bật hoặc tắt; Sản phẩm `active` luôn có ít nhất một Phương thức bán bật và hợp lệ ([ADR 0019](../../../../../canonical/adr/0019-product-lifecycle-with-toggled-offerings.md), BR-CAT-20). Giá từ lưu trên May đo, chỉ để hiển thị (BR-CAT-21). Cân nặng chỉ bắt buộc khi bật Hàng có sẵn (BR-CAT-06). Ảnh không gắn màu là ảnh chung; ảnh theo Vải thuộc Vải (BR-CAT-05). Nhãn "Hết hàng" chỉ xét Hàng có sẵn (BR-CAT-08).
