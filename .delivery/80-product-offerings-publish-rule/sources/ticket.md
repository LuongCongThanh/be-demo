---
status: todo
pr:
blocked-by:
  - 79-garment-type-fit-gender-size-charts
---

# Phương thức bán Hàng có sẵn và May đo: điều kiện đăng bán và danh sách Storefront

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 84 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 80 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**Blocked by:** 79

**Nguồn:** [ADR 0019](../../../../canonical/adr/0019-product-lifecycle-with-toggled-offerings.md); BR-CAT-01, 02, 04, 05, 06, 08, 20, 21, 28, 29; US-802 AC1, AC4, AC6; US-803 AC2; [map quyết định](../../initiatives/product-offerings/map.md) ticket 03, 11.

**Việc cần làm:**

- Sản phẩm có hai Phương thức bán, mỗi cái bật hoặc tắt: Hàng có sẵn và May đo. May đo có Giá từ (số nguyên VND > 0, cần có để May đo hợp lệ khi đăng bán; Nháp được để trống). Trạng thái Sản phẩm giữ nguyên `draft/active/archived`.
- Luật BR-CAT-20 kiểm ở Backend tại **mọi** thao tác có thể làm Sản phẩm `active` mất điều kiện: đổi trạng thái, tắt Phương thức bán, archive Biến thể cuối, xoá cân nặng, xoá Giá từ. Hàng có sẵn hợp lệ khi có ít nhất một Biến thể `active`, có cân nặng và có Phom nếu Loại trang phục yêu cầu (BR-CAT-22). Ở ticket này May đo hợp lệ khi có Giá từ; ticket 81 thêm điều kiện "ít nhất một Vải đang hiện".
- Lưu Nháp theo BR-CAT-28: chỉ cần tên, Danh mục, Giới tính, Loại trang phục nếu có và ít nhất một Phương thức bán được chọn; cân nặng, Phom, Giá từ, Vải, Biến thể và ảnh được bổ sung sau. Giá trị đã nhập vẫn phải hợp lệ.
- Cân nặng nullable; cần cho Hàng có sẵn hợp lệ khi đăng bán (BR-CAT-06). Phom của ticket 79 tương tự; bản Nháp được chưa nhập.
- Chuyển từ `draft` hoặc `archived` sang `active` cần ít nhất 3 ảnh khác nhau đã gắn với chính Sản phẩm, chung hoặc theo màu (BR-CAT-29). Áp dụng cho Sản phẩm mới và cũ, không bắt riêng 3 ảnh cho mỗi màu; ảnh Vải và ảnh món thành phần không thay thế ảnh Sản phẩm.
- Giữ ảnh cũ khi ngừng bán hoặc mở bán lại mẫu; không gỡ/xoá hay buộc tải lại. Ảnh cũ vẫn được tính vào mức tối thiểu (BR-CAT-29.3).
- Trước khi bật quy tắc mới, rà soát và bổ sung ảnh cho Sản phẩm cũ chưa đủ 3 ảnh; giữ nguyên trạng thái trong lúc rà soát. Migration không tự ngừng bán hàng loạt (BR-CAT-29.4).
- `ProductImage.colorId` nullable: ảnh không màu là ảnh chung (BR-CAT-05). Giữ index một ảnh chính cho mỗi (Sản phẩm, màu) và thêm một ảnh chính cho nhóm ảnh chung.
- Nhãn "Hết hàng" (BR-CAT-08) chỉ xét Hàng có sẵn.
- Migration: mọi Sản phẩm hiện có bật Hàng có sẵn, tắt May đo; không đổi trạng thái Sản phẩm nào.
- API Admin bật/tắt Phương thức bán, nhập Giá từ. Response Sản phẩm (Admin và chi tiết công khai) có khối `readyToWear` và `bespoke` (`priceFrom`); Biến thể có thể rỗng.
- OpenAPI Contract: **Breaking Change** (tăng minor). Ghi trong PR danh sách thay đổi phá để CMS và Storefront nâng.

### Tiêu chí nghiệm thu

- [ ] Unit test cho BR-CAT-20 với từng thao tác ở trên; API e2e: Sản phẩm chỉ May đo đăng được không cần Biến thể và cân nặng; tắt Phương thức bán cuối của Sản phẩm `active` trả lỗi; gọi API trực tiếp cũng bị từ chối.
- [ ] API e2e: lưu Nháp Hàng có sẵn chưa có cân nặng/Phom/Biến thể/ảnh và Nháp May đo chưa có Giá từ được; dữ liệu đã nhập sai vẫn bị từ chối.
- [ ] API e2e: đăng bán hoặc mở bán lại với 0, 1 hoặc 2 ảnh bị từ chối; 3 ảnh khác nhau, chung hoặc theo màu, đủ điều kiện ảnh; không bắt 3 ảnh riêng cho mỗi màu. Có ảnh nhưng không có Phương thức bán hợp lệ vẫn bị từ chối.
- [ ] API e2e: Hàng có sẵn đủ dữ liệu và có ảnh đăng bán được dù tồn kho bằng 0; bản Nháp không xuất hiện trên storefront.
- [ ] Integration test migration: Sản phẩm cũ bật Hàng có sẵn, trạng thái và ảnh cũ không đổi; kể cả Sản phẩm thiếu ảnh cũng không tự bị ngừng bán. Kiểm tra trước rollout có danh sách rà soát và xác nhận đã bổ sung đủ 3 ảnh trước khi bật quy tắc.
- [ ] API e2e: ngừng bán rồi mở bán lại giữ bộ ảnh cũ; có đủ 3 ảnh cũ thì không yêu cầu upload lại.
- [ ] Ảnh không màu tạo và đọc được; ảnh chính theo màu vẫn đúng.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff được rà và ghi là breaking.

### Phần gộp từ Ticket 84: Danh sách, tìm kiếm và bộ lọc Storefront cho Phương thức bán

**Nguồn:** BR-CAT-08, 12, 13, 27; US-101 AC4; US-102 AC6; [map quyết định](../../initiatives/product-offerings/map.md) ticket 09.

**Việc cần làm:**

- Danh sách, tìm kiếm và sắp xếp bán chạy công khai gồm cả Sản phẩm chỉ có May đo.
- Lọc theo size hoặc màu loại Sản phẩm chỉ có May đo.
- Lọc và sắp xếp theo giá dùng Giá từ cho Sản phẩm chỉ có May đo, Giá áp dụng cho Sản phẩm có Hàng có sẵn.
- Mỗi mục trong danh sách có khối `readyToWear` (khoảng Giá áp dụng, còn hàng hay không) và `bespoke` (`priceFrom`), cùng hình dạng với chi tiết ở ticket 80.
- Cập nhật OpenAPI Contract (đổi response danh sách; rà xem có phá không).

#### Tiêu chí nghiệm thu

- [ ] API e2e: Sản phẩm chỉ May đo xuất hiện trong danh sách và tìm kiếm; biến mất khi lọc size hoặc màu; lọc và sắp xếp giá đúng với cả hai loại.
- [ ] Không hồi quy US-101, US-102, US-103 hiện có.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; OpenAPI diff được rà.
