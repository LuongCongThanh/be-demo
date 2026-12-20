---
status: done
pr: #318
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

- [x] Unit test cho BR-CAT-20 với từng thao tác ở trên; API e2e: Sản phẩm chỉ May đo đăng được không cần Biến thể và cân nặng; tắt Phương thức bán cuối của Sản phẩm `active` trả lỗi; gọi API trực tiếp cũng bị từ chối.
- [x] API e2e: lưu Nháp Hàng có sẵn chưa có cân nặng/Phom/Biến thể/ảnh và Nháp May đo chưa có Giá từ được; dữ liệu đã nhập sai vẫn bị từ chối.
- [x] API e2e: đăng bán hoặc mở bán lại với 0, 1 hoặc 2 ảnh bị từ chối; 3 ảnh khác nhau, chung hoặc theo màu, đủ điều kiện ảnh; không bắt 3 ảnh riêng cho mỗi màu. Có ảnh nhưng không có Phương thức bán hợp lệ vẫn bị từ chối.
- [x] API e2e: Hàng có sẵn đủ dữ liệu và có ảnh đăng bán được dù tồn kho bằng 0; bản Nháp không xuất hiện trên storefront.
- [ ] Integration test migration: Sản phẩm cũ bật Hàng có sẵn, trạng thái và ảnh cũ không đổi; kể cả Sản phẩm thiếu ảnh cũng không tự bị ngừng bán. Kiểm tra trước rollout có danh sách rà soát và xác nhận đã bổ sung đủ 3 ảnh trước khi bật quy tắc.
  - Ghi chú (2026-12-18): integration test migration và danh sách rà soát (`npm run audit:product-images`, chỉ đọc) đã có trong PR #318. "Xác nhận đã bổ sung đủ 3 ảnh" là bước người làm khi phát hành, trên DB thật; chưa làm nên ô này để trống.
- [x] API e2e: ngừng bán rồi mở bán lại giữ bộ ảnh cũ; có đủ 3 ảnh cũ thì không yêu cầu upload lại.
- [x] Ảnh không màu tạo và đọc được; ảnh chính theo màu vẫn đúng.
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff được rà và ghi là breaking.

### Phần gộp từ Ticket 84

Ngày 2026-12-18, theo quyết định của người dùng, phần này (danh sách, tìm kiếm và bộ lọc Storefront cho Phương thức bán) tách sang [Ticket 122](../done/122-storefront-offering-listing.md) để đóng Ticket 80.

## Kết quả

- PR #318 (squash `f3151ff` trên `dev`). Sản phẩm có hai Phương thức bán: Hàng có sẵn và May đo kèm Giá từ (VND số nguyên > 0). Admin bật, tắt và nhập Giá từ khi tạo, sửa; `enabled: null` trả 400. Response Admin và chi tiết công khai có khối `readyToWear` (khoảng giá, `inStock`) và `bespoke` (`priceFrom`); Sản phẩm tắt Hàng có sẵn trả `variants: []`.
- BR-CAT-20 kiểm dưới khoá dòng Sản phẩm ở mọi thao tác có thể làm Sản phẩm `active` mất Phương thức bán hợp lệ cuối: đổi trạng thái, tắt Phương thức bán, xoá cân nặng, Phom hoặc Giá từ, archive Biến thể cuối (cả `POST .../archive` và `PATCH` Biến thể), xoá ảnh làm còn dưới 3 ảnh. Sản phẩm `active` cũ đã thiếu điều kiện vẫn sửa được khi lần sửa không làm mất điều kiện (Q7, chỉ ở `PATCH` Sản phẩm).
- Nháp lưu với tên, Danh mục, Giới tính và ít nhất một Phương thức bán (BR-CAT-28); tắt cả hai trả 400 kể cả với Nháp. `weight_grams` và `product_images.color_id` nullable; ảnh chung có một ảnh chính riêng.
- Đăng bán hoặc mở bán lại cần 3 ảnh khác nhau của chính Sản phẩm, đếm theo `storageKey` khác nhau (BR-CAT-29.1); archive và mở bán lại giữ ảnh. Script `npm run audit:product-images` (chỉ đọc) liệt kê Sản phẩm `ACTIVE`, `ARCHIVED` dưới 3 ảnh.
- Migration `20261218100000_product_offerings` bật Hàng có sẵn, tắt May đo cho Sản phẩm cũ, giữ trạng thái và ảnh. Checkout từ chối Biến thể của Sản phẩm tắt Hàng có sẵn hoặc thiếu cân nặng; chi tiết storefront không trả Biến thể khi Hàng có sẵn tắt.
- Contract: Breaking Change ở response và input Sản phẩm; CI phát hành Contract Version `openapi-v0.16.0` (tăng minor) từ `f3151ff`. CMS và Storefront tự nâng bản pin.
- Kiểm: unit 1200/1200 toàn repo (sau khi sửa theo review); e2e 124/126 trên 8 spec của Ticket (2 `it.skip` có sẵn ở giỏ); TC-OFFER-001..009, TC-OFFER-012 đạt; `prisma migrate diff` rỗng; CI PR #318. Báo cáo giao Ticket: `.delivery/tickets/80-product-offerings-publish-rule/`.

Còn lại:

- Phần gộp từ Ticket 84 tách sang [Ticket 122](../done/122-storefront-offering-listing.md): danh sách, tìm kiếm Storefront chưa có Sản phẩm chỉ May đo; từ PR #318, mỗi mục danh sách Storefront trả khối `readyToWear` với `minPrice`, `maxPrice`, `inStock` đều `null` (giá trị giữ chỗ).
- Thêm vào giỏ chỉ xét trạng thái Biến thể, không xét Sản phẩm: Biến thể của Sản phẩm tắt Hàng có sẵn vẫn vào giỏ được, checkout mới từ chối. Cùng gốc với Ticket 70 (đã gộp vào [Ticket 105](../todo/105-remove-guest-checkout.md)); test `it.skip` ở `test/storefront/cart/cart.e2e-spec.ts`.
- Hàng có sẵn của Bộ vest hiện vẫn bị đòi cân nặng; BR-CAT-06 miễn cho Bộ vest. Để cho [Ticket 83](../done/83-suits.md).
- Bước phát hành: chạy `npm run audit:product-images` trên DB thật và bổ sung đủ 3 ảnh trước khi bật quy tắc (BR-CAT-29.4); chưa làm.
- Nợ cấu trúc code của module Product: [Ticket 123](../todo/123-catalog-product-layering-cleanup.md).
- Chưa có e2e hai request song song và e2e checkout khi cân nặng `null` (báo cáo giao Ticket, P5).
