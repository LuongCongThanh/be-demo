---
status: todo
pr:
blocked-by: []
---

# Loại trang phục, Phom và luật Giới tính của Sản phẩm

## Yêu cầu

**Blocked by:** —

**Nguồn:** BR-CAT-14, BR-CAT-22 (`docs/canonical/business/04-business-rules.md`); US-802 AC5; [map quyết định](../../initiatives/product-offerings/map.md) ticket 02, 11.

**Việc cần làm:**

- Thêm vào Sản phẩm Loại trang phục (Áo vest, Quần âu, Gile, Sơ mi, Bộ vest, hoặc trống) và Phom (Ôm, Vừa, Rộng, hoặc trống). Hai cột nullable; migration không điền giá trị cho Sản phẩm cũ và không suy đoán từ tên.
- API Admin tạo và sửa Sản phẩm nhận và trả hai trường này.
- Kiểm ở Backend: Sản phẩm có Loại trang phục chỉ nhận Giới tính Nam hoặc Nữ. Bản Nháp được thiếu Phom để bổ sung sau (BR-CAT-28); Hàng có sẵn của Sản phẩm có Loại trang phục (trừ Bộ vest) cần Phom để hợp lệ khi đăng bán (BR-CAT-22). Ở ticket này mọi Sản phẩm đều là Hàng có sẵn và "đăng bán" là mọi thao tác làm Sản phẩm `active` qua API hiện có (tạo, `unarchive`); ticket 80 thêm `publish`, hai Phương thức bán và gom kiểm này vào điều kiện đăng bán chung.
- Response Sản phẩm công khai trả Loại trang phục và Phom.
- Cập nhật OpenAPI Contract (thêm trường, không phá).

### Tiêu chí nghiệm thu

- [ ] Unit test cho luật Giới tính và Phom; API e2e: tạo/sửa đúng, Unisex hoặc Trẻ em với Loại trang phục trả 400; lưu Nháp thiếu Phom được, Phom đã nhập phải thuộc danh sách, đăng bán Hàng có sẵn của Sản phẩm có Loại trang phục (trừ Bộ vest) thiếu Phom bị từ chối.
- [ ] Sản phẩm cũ sau migration giữ nguyên dữ liệu, Loại trang phục và Phom trống.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff chỉ thêm trường.
