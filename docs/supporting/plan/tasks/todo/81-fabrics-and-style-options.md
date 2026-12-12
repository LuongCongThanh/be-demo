---
status: todo
pr:
blocked-by:
  - 80-product-offerings-publish-rule
---

# Vải, Kiểu ve, Kiểu cổ và danh sách Vải của mẫu May đo

## Yêu cầu

**Blocked by:** 80

**Nguồn:** BR-CAT-09, 20, 24, 25; US-807; US-104 AC4; [map quyết định](../../initiatives/product-offerings/map.md) ticket 07.

**Việc cần làm:**

- Vải: thành phần, cấp Super (với len), trọng lượng g/m, hoa văn, mùa, nhãn nguồn ("Có tại tiệm" hoặc "Đặt từ nhà cung cấp"), một màu trong bảng màu dùng chung, ảnh; trạng thái hiện hoặc ẩn. Không lưu số mét hay định mức.
- Kiểu ve và Kiểu cổ: tên, ảnh người mẫu mặc kiểu đó, hiện hoặc ẩn.
- Mục đã được dùng không xoá cứng được, chỉ ẩn; mục ẩn không hiện trên web và không chọn được mới.
- Mỗi Sản phẩm bật May đo có danh sách Vải chọn được. BR-CAT-20: May đo chỉ hợp lệ khi có ít nhất một Vải đang hiện; ẩn Vải làm một Sản phẩm `active` mất Phương thức bán hợp lệ cuối cùng thì bị từ chối.
- Bản Nháp được chưa chọn Vải (BR-CAT-28). Khi đăng bán Sản phẩm chỉ có May đo phải có Giá từ, ít nhất một Vải đang hiện và ít nhất 3 ảnh khác nhau của Sản phẩm (BR-CAT-20, BR-CAT-29); ảnh Vải không thay thế ảnh của Sản phẩm.
- API Admin quản lý Vải, Kiểu ve, Kiểu cổ, danh sách Vải của Sản phẩm (Admin).
- API công khai: danh sách Vải lọc theo mùa, hoa văn, màu; chi tiết Sản phẩm bật May đo trả tuỳ chọn theo BR-CAT-25 (Áo vest và Bộ vest: Vải, Phom, Kiểu ve; Sơ mi: Vải, Phom, Kiểu cổ; Quần âu và Gile: Vải, Phom). Không trả số mét.
- Cập nhật OpenAPI Contract (thêm endpoint và trường).

### Tiêu chí nghiệm thu

- [ ] API e2e: CRUD và ẩn Vải, Kiểu ve, Kiểu cổ theo quyền Admin; xoá mục đã dùng bị từ chối; mục ẩn không xuất hiện ở API công khai.
- [ ] Unit test cho điều kiện May đo hợp lệ và luật ẩn Vải; e2e lọc Vải theo mùa, hoa văn, màu.
- [ ] API e2e: lưu Nháp May đo chưa có Vải được; đăng bán khi thiếu Vải đang hiện hoặc có dưới 3 ảnh Sản phẩm bị từ chối; có đủ dữ liệu thì đăng bán được, không cần Biến thể hay cân nặng.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff được rà.
