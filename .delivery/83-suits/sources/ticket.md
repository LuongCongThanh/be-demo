---
status: todo
pr:
blocked-by:
  - 80-product-offerings-publish-rule
---

# Bộ vest liên kết Áo vest, Quần âu và Gile

## Yêu cầu

**Blocked by:** 80

**Nguồn:** [ADR 0020](../../../../canonical/adr/0020-suit-links-products-and-cart-holds-only-variants.md); BR-CAT-06, 20, 26; US-808; US-104 AC5; [map quyết định](../../initiatives/product-offerings/map.md) ticket 04, 05.

**Việc cần làm:**

- Sản phẩm Loại trang phục Bộ vest không có Biến thể riêng và không cần cân nặng. Hàng có sẵn của nó liên kết đúng một Áo vest, một Quần âu, tối đa một Gile; các món cùng Giới tính với Bộ vest. Backend từ chối sai loại, sai số lượng, khác Giới tính, hoặc thêm Biến thể vào Bộ vest.
- Sau PR #318 (Ticket 80), điều kiện Hàng có sẵn trong `src/modules/catalog/product/models/product-offering.rules.ts` vẫn đòi cân nặng và Biến thể `active` với cả Bộ vest. Thay bằng điều kiện liên kết ở trên và bỏ đòi cân nặng cho Bộ vest (BR-CAT-06).
- Lưu Nháp trước khi liên kết đủ các món được phép (BR-CAT-28); liên kết đã nhập vẫn phải đúng loại và Giới tính. Đăng bán cần đủ liên kết cho Hàng có sẵn hợp lệ, hoặc May đo hợp lệ, và có ít nhất 3 ảnh khác nhau gắn với chính Sản phẩm Bộ vest (BR-CAT-20, BR-CAT-29).
- BR-CAT-20: Hàng có sẵn của Bộ vest hợp lệ khi Áo vest và Quần âu đều `active` với Hàng có sẵn hợp lệ. Thao tác trên một món (archive, tắt Hàng có sẵn, archive Biến thể cuối) bị từ chối nếu nó làm một Bộ vest `active` mất Phương thức bán hợp lệ cuối cùng; nếu Bộ vest còn May đo hợp lệ thì thao tác được phép và Bộ vest chỉ còn bán May đo.
- May đo của Bộ vest dùng Giá từ và danh sách Vải như Sản phẩm khác (ticket 80, 81).
- API Admin liên kết các món. Chi tiết công khai của Bộ vest trả các món kèm Biến thể, Giá áp dụng và tồn kho của từng món.
- Giỏ hàng, Tính thử, Đơn hàng **không đổi**: Storefront thêm từng Biến thể của các món bằng API Giỏ hàng hiện có. Không có giảm giá theo bộ.
- Cập nhật OpenAPI Contract.

### Tiêu chí nghiệm thu

- [ ] Unit test cho luật liên kết và điều kiện hợp lệ; API e2e: tạo Bộ vest đúng, các lỗi sai loại/Giới tính, archive Quần âu của Bộ vest `active` chỉ có Hàng có sẵn bị từ chối.
- [ ] API e2e: lưu Nháp Bộ vest chưa đủ liên kết được; không đăng bán Bộ vest chỉ có Hàng có sẵn khi thiếu Áo vest hoặc Quần âu hợp lệ; đủ liên kết nhưng có dưới 3 ảnh Bộ vest vẫn bị từ chối, dù các món đã có ảnh.
- [ ] E2E: thêm Biến thể của các món vào Giỏ hàng rồi đặt COD, tồn kho trừ theo từng Biến thể.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff được rà.
