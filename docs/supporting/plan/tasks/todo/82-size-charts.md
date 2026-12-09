---
status: todo
pr:
blocked-by:
  - 79-garment-type-fit-gender
---

# Bảng số đo theo Loại trang phục và Giới tính

## Yêu cầu

**Blocked by:** 79

**Nguồn:** BR-CAT-23; US-806; [map quyết định](../../initiatives/product-offerings/map.md) ticket 06.

**Cần chốt trước khi bắt đầu:** danh sách cột số đo cơ thể của từng Loại trang phục (Áo vest, Quần âu, Gile, Sơ mi). Gợi ý từ phiếu đo nháp của [nghiên cứu may bộ vest](https://github.com/LuongCongThanh/fe-ecommerce-nike-style/blob/dev/docs/supporting/research/suit-tailoring-domain.md); người dùng hoặc thợ của cửa hàng chốt. Ghi danh sách vào BR-CAT-23 trong cùng PR.

**Việc cần làm:**

- Mỗi cặp Loại trang phục × Giới tính (Nam, Nữ) có một Bảng số đo; Bộ vest không có bảng riêng. Hàng là nhãn size trong danh sách size; cột là số đo cơ thể cố định theo Loại trang phục; giá trị cm, bội 0,5.
- API Admin đọc và sửa bảng; size đã ẩn vẫn giữ dòng cũ.
- API công khai đọc Bảng số đo theo Loại trang phục và Giới tính của một Sản phẩm.
- Cập nhật OpenAPI Contract (thêm endpoint).

### Tiêu chí nghiệm thu

- [ ] Unit test cho kiểm giá trị (dương, bội 0,5, đúng cột); API e2e: Admin sửa, Người mua đọc, Staff không sửa được.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff được rà.
