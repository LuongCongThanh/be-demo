---
status: todo
pr:
blocked-by:
  - 79-garment-type-fit-gender
---

# Phương thức bán Hàng có sẵn và May đo, điều kiện đăng bán

## Yêu cầu

**Blocked by:** 79

**Nguồn:** [ADR 0019](../../../../canonical/adr/0019-product-lifecycle-with-toggled-offerings.md); BR-CAT-01, 02, 04, 05, 06, 08, 20, 21; US-802 AC1, AC4, AC6; US-803 AC2; [map quyết định](../../initiatives/product-offerings/map.md) ticket 03, 11.

**Việc cần làm:**

- Sản phẩm có hai Phương thức bán, mỗi cái bật hoặc tắt: Hàng có sẵn và May đo. May đo có Giá từ (số nguyên VND > 0, bắt buộc khi bật). Trạng thái Sản phẩm giữ nguyên `draft/active/archived`.
- Luật BR-CAT-20 kiểm ở Backend tại **mọi** thao tác có thể làm Sản phẩm `active` mất điều kiện: đổi trạng thái, tắt Phương thức bán, archive Biến thể cuối, xoá cân nặng, xoá Giá từ. Hàng có sẵn hợp lệ khi có ít nhất một Biến thể `active` và có cân nặng. Ở ticket này May đo hợp lệ khi có Giá từ; ticket 81 thêm điều kiện "ít nhất một Vải đang hiện".
- Cân nặng nullable; chỉ bắt buộc khi bật Hàng có sẵn (BR-CAT-06). Luật Phom của ticket 79 chỉ áp khi bật Hàng có sẵn.
- `ProductImage.colorId` nullable: ảnh không màu là ảnh chung (BR-CAT-05). Giữ index một ảnh chính cho mỗi (Sản phẩm, màu) và thêm một ảnh chính cho nhóm ảnh chung.
- Nhãn "Hết hàng" (BR-CAT-08) chỉ xét Hàng có sẵn.
- Migration: mọi Sản phẩm hiện có bật Hàng có sẵn, tắt May đo; không đổi trạng thái Sản phẩm nào.
- API Admin bật/tắt Phương thức bán, nhập Giá từ. Response Sản phẩm (Admin và chi tiết công khai) có khối `readyToWear` và `bespoke` (`priceFrom`); Biến thể có thể rỗng.
- OpenAPI Contract: **Breaking Change** (tăng minor). Ghi trong PR danh sách thay đổi phá để CMS và Storefront nâng.

### Tiêu chí nghiệm thu

- [ ] Unit test cho BR-CAT-20 với từng thao tác ở trên; API e2e: Sản phẩm chỉ May đo đăng được không cần Biến thể và cân nặng; tắt Phương thức bán cuối của Sản phẩm `active` trả lỗi; gọi API trực tiếp cũng bị từ chối.
- [ ] Integration test migration: Sản phẩm cũ bật Hàng có sẵn, trạng thái không đổi.
- [ ] Ảnh không màu tạo và đọc được; ảnh chính theo màu vẫn đúng.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff được rà và ghi là breaking.
