---
status: done
pr: #317
blocked-by: []
---

# Loại trang phục, Phom, luật Giới tính và Bảng số đo

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 82 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 79 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**Blocked by:** —

**Nguồn:** BR-CAT-14, BR-CAT-22 (`docs/canonical/business/04-business-rules.md`); US-802 AC5; [map quyết định](../../initiatives/product-offerings/map.md) ticket 02, 11.

**Việc cần làm:**

- Thêm vào Sản phẩm Loại trang phục (Áo vest, Quần âu, Gile, Sơ mi, Bộ vest, hoặc trống) và Phom (Ôm, Vừa, Rộng, hoặc trống). Hai cột nullable; migration không điền giá trị cho Sản phẩm cũ và không suy đoán từ tên.
- API Admin tạo và sửa Sản phẩm nhận và trả hai trường này.
- Kiểm ở Backend: Sản phẩm có Loại trang phục chỉ nhận Giới tính Nam hoặc Nữ. Bản Nháp được thiếu Phom để bổ sung sau (BR-CAT-28); Hàng có sẵn của Sản phẩm có Loại trang phục (trừ Bộ vest) cần Phom để hợp lệ khi đăng bán (BR-CAT-22). Ở ticket này mọi Sản phẩm đều là Hàng có sẵn và "đăng bán" là mọi thao tác làm Sản phẩm `active` qua API hiện có (tạo, `unarchive`); ticket 80 thêm `publish`, hai Phương thức bán và gom kiểm này vào điều kiện đăng bán chung.
- Response Sản phẩm công khai trả Loại trang phục và Phom.
- Cập nhật OpenAPI Contract (thêm trường, không phá).

### Tiêu chí nghiệm thu

- [x] Unit test cho luật Giới tính và Phom; API e2e: tạo/sửa đúng, Unisex hoặc Trẻ em với Loại trang phục trả 400; lưu Nháp thiếu Phom được, Phom đã nhập phải thuộc danh sách, đăng bán Hàng có sẵn của Sản phẩm có Loại trang phục (trừ Bộ vest) thiếu Phom bị từ chối.
- [x] Sản phẩm cũ sau migration giữ nguyên dữ liệu, Loại trang phục và Phom trống.
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff chỉ thêm trường.

### Phần gộp từ Ticket 82: Bảng số đo theo Loại trang phục và Giới tính

**Nguồn:** BR-CAT-23; US-806; [map quyết định](../../initiatives/product-offerings/map.md) ticket 06.

**Đã chốt (2026-12-16), ghi ở BR-CAT-23:** bộ cột gọn: Áo vest ngực, eo, rộng vai, dài tay; Quần âu eo, mông, dài trong chân; Gile ngực, eo; Sơ mi cổ, ngực, eo, dài tay.

**Cần chốt trước khi bắt đầu (ghi chú gốc):** danh sách cột số đo cơ thể của từng Loại trang phục (Áo vest, Quần âu, Gile, Sơ mi). Gợi ý từ phiếu đo nháp của [nghiên cứu may bộ vest](https://github.com/LuongCongThanh/fe-ecommerce-nike-style/blob/dev/docs/supporting/research/suit-tailoring-domain.md); người dùng hoặc thợ của cửa hàng chốt. Ghi danh sách vào BR-CAT-23 trong cùng PR.

**Việc cần làm:**

- Mỗi cặp Loại trang phục × Giới tính (Nam, Nữ) có một Bảng số đo; Bộ vest không có bảng riêng. Hàng là nhãn size trong danh sách size; cột là số đo cơ thể cố định theo Loại trang phục; giá trị cm, bội 0,5.
- API Admin đọc và sửa bảng; size đã ẩn vẫn giữ dòng cũ.
- API công khai đọc Bảng số đo theo Loại trang phục và Giới tính của một Sản phẩm.
- Cập nhật OpenAPI Contract (thêm endpoint).

#### Tiêu chí nghiệm thu

- [x] Unit test cho kiểm giá trị (dương, bội 0,5, đúng cột); API e2e: Admin sửa, Người mua đọc, Staff không sửa được.
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff được rà.

## Kết quả

- Sản phẩm có Loại trang phục (`garmentType`) và Phom (`fit`), hai cột nullable; migration không điền giá trị cho Sản phẩm cũ. Admin tạo, sửa và Storefront đọc hai trường này; OpenAPI chỉ thêm trường và endpoint.
- Sản phẩm có Loại trang phục chỉ nhận Giới tính Nam hoặc Nữ (400 nếu khác). Nháp được thiếu Phom; tạo `ACTIVE` hoặc `unarchive` Sản phẩm có Loại trang phục (trừ Bộ vest) thiếu Phom trả 400. Kiểm khi mở bán lại chạy trên chính bản đọc mà lệnh ghi dùng.
- Bảng số đo (bảng `size_chart_values`): Admin đọc cả bảng, đặt hoặc xoá từng dòng size theo Loại trang phục × Giới tính; giá trị cm, dương, bội 0,5, tối đa 1000, lưu theo mm; Bộ vest không có bảng. Size đã ẩn giữ dòng và vẫn sửa được; Staff đọc được, ghi bị 403.
- `GET /products/:id/size-chart` trả bảng của Sản phẩm; không có Loại trang phục, Bộ vest hoặc Sản phẩm không công khai trả 404; bảng chưa nhập trả `rows: []`; size đã ẩn không hiện.
- Bộ vest đọc bảng của từng món chờ [Ticket 83](../todo/83-suits.md). Phương thức bán và điều kiện đăng bán chung làm ở [Ticket 80](../done/80-product-offerings-publish-rule.md).
- Kiểm: unit 186/186 và e2e 63/63 trên các spec của Ticket, TC-GARMENT-001..006 và TC-SIZECHART-001..006 đạt; `prisma migrate diff` rỗng trên DB test; CI PR #317.
