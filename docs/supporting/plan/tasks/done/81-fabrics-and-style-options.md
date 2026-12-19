---
status: done
pr: #323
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

## Kết quả

- PR #323. Danh mục Vải do Admin quản lý: mã (không đổi), tên, thành phần, cấp Super (80–250, chỉ Vải len), g/m, hoa văn, mùa, nhãn nguồn, một màu đang hiện trong bảng màu, ảnh presign; không lưu số mét. Vải đã gắn Sản phẩm chỉ ẩn, xoá trả 409.
- Kiểu ve và Kiểu cổ chung bảng `style_options` (Q15), Admin thêm, sửa, ẩn, xoá (Q4: chưa nơi nào tham chiếu), ảnh người mẫu; quyền dùng lại `CATALOG_PRODUCT_OPTION_*` (Q5).
- `PUT /admin/products/:id/fabrics` thay cả danh sách Vải của Sản phẩm; chi tiết Admin trả `bespoke.fabricIds`. May đo hợp lệ cần Giá từ và ≥ 1 Vải đang hiện; ẩn hoặc gỡ Vải làm Sản phẩm `active` mất Phương thức bán hợp lệ cuối trả 400. Đăng bán khoá chia sẻ các Vải của Sản phẩm, nên chạy đồng thời với lệnh ẩn Vải vẫn đúng.
- `GET /fabrics` công khai: Vải đang hiện, lọc mùa, hoa văn, màu. Chi tiết Sản phẩm công khai trả `bespoke.options` theo Loại trang phục (BR-CAT-25.1), `null` khi May đo tắt.
- Migration `20261219100000_fabrics_and_style_options`. Contract: Breaking Change ở chi tiết Sản phẩm (`bespoke.fabricIds`, `bespoke.options`), 14 path mới; CI phát hành Contract Version mới khi merge.
- Kiểm: unit 257/257 của Ticket, e2e 128/128 trên 6 spec, TC-FAB-001..009, `prisma migrate diff` rỗng. Báo cáo giao Ticket: `.delivery/tickets/81-fabrics-and-style-options/`.

Còn lại:

- Chưa có test unarchive Sản phẩm May đo khi mọi Vải đã ẩn (cùng đường kiểm với đăng bán).
- List Vải, Kiểu ve, Kiểu cổ trả mảng, không phân trang, như size và màu.
- Khi Yêu cầu tư vấn tham chiếu Kiểu ve/cổ, đổi xoá thành chỉ ẩn.
