---
status: todo
pr:
blocked-by:
  - 80-product-offerings-publish-rule
---

# Danh sách, tìm kiếm và bộ lọc Storefront cho Phương thức bán

## Yêu cầu

**Blocked by:** 80

**Nguồn:** BR-CAT-08, 12, 13, 27; US-101 AC4; US-102 AC6; [map quyết định](../../initiatives/product-offerings/map.md) ticket 09.

**Việc cần làm:**

- Danh sách, tìm kiếm và sắp xếp bán chạy công khai gồm cả Sản phẩm chỉ có May đo.
- Lọc theo size hoặc màu loại Sản phẩm chỉ có May đo.
- Lọc và sắp xếp theo giá dùng Giá từ cho Sản phẩm chỉ có May đo, Giá áp dụng cho Sản phẩm có Hàng có sẵn.
- Mỗi mục trong danh sách có khối `readyToWear` (khoảng Giá áp dụng, còn hàng hay không) và `bespoke` (`priceFrom`), cùng hình dạng với chi tiết ở ticket 80.
- Cập nhật OpenAPI Contract (đổi response danh sách; rà xem có phá không).

### Tiêu chí nghiệm thu

- [ ] API e2e: Sản phẩm chỉ May đo xuất hiện trong danh sách và tìm kiếm; biến mất khi lọc size hoặc màu; lọc và sắp xếp giá đúng với cả hai loại.
- [ ] Không hồi quy US-101, US-102, US-103 hiện có.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; OpenAPI diff được rà.
