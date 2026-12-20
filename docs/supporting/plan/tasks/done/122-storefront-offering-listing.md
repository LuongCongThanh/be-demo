---
status: done
pr: #325
blocked-by:
  - 80-product-offerings-publish-rule
---

# Danh sách, tìm kiếm và bộ lọc Storefront cho Phương thức bán

Cross-repo blocked by: —

## Yêu cầu

> Tách ngày 2026-12-18 từ [Ticket 80](../done/80-product-offerings-publish-rule.md) theo quyết định của người dùng, để đóng Ticket 80 sau PR #318. Đây là phần tiếp của [Ticket 84](../wontfix/84-storefront-offering-listing.md) (wontfix, đã gộp vào Ticket 80 ngày 2026-12-15); nội dung chép nguyên từ mục "Phần gộp từ Ticket 84" của Ticket 80, thêm mục giá trị giữ chỗ bên dưới.

**Blocked by:** 80

**Nguồn:** BR-CAT-08, 12, 13, 27; US-101 AC4; US-102 AC6; [map quyết định](../../initiatives/product-offerings/map.md) ticket 09.

**Hiện trạng sau PR #318:** mỗi mục trong danh sách Storefront (`GET /products`) đã có khối `readyToWear` và `bespoke`, nhưng `readyToWear.minPrice`, `maxPrice` và `inStock` luôn là `null` (giá trị giữ chỗ: `ProductService.findAll` gọi `toProductResponse` không kèm số liệu Biến thể). Sản phẩm chỉ May đo chưa có trong danh sách và tìm kiếm.

**Việc cần làm:**

- Danh sách, tìm kiếm và sắp xếp bán chạy công khai gồm cả Sản phẩm chỉ có May đo.
- Lọc theo size hoặc màu loại Sản phẩm chỉ có May đo.
- Lọc và sắp xếp theo giá dùng Giá từ cho Sản phẩm chỉ có May đo, Giá áp dụng cho Sản phẩm có Hàng có sẵn.
- Mỗi mục trong danh sách có khối `readyToWear` (khoảng Giá áp dụng, còn hàng hay không) và `bespoke` (`priceFrom`), cùng hình dạng với chi tiết ở ticket 80.
- Mục danh sách trả giá trị thật cho `readyToWear.minPrice`, `maxPrice`, `inStock` thay cho `null` giữ chỗ từ PR #318 (Hàng có sẵn tắt thì vẫn `null`, như chi tiết). Đây là thay đổi Contract: giá trị của trường đổi dù kiểu không đổi; ghi trong PR để CMS và Storefront biết.
- Bộ vest (Ticket 83, quyết định Q7): Bộ vest không có Biến thể nên chưa có trong danh sách; đưa vào danh sách, tìm kiếm với giá là tổng Giá áp dụng của các món như chi tiết (`readyToWear` của Bộ vest).
- Cập nhật OpenAPI Contract (đổi response danh sách; rà xem có phá không).

### Tiêu chí nghiệm thu

- [x] API e2e: Sản phẩm chỉ May đo xuất hiện trong danh sách và tìm kiếm; biến mất khi lọc size hoặc màu; lọc và sắp xếp giá đúng với cả hai loại.
- [x] API e2e: mục danh sách của Sản phẩm có Hàng có sẵn trả `minPrice`, `maxPrice` theo Giá áp dụng và `inStock` đúng tồn khả dụng, không còn `null`.
- [x] Không hồi quy US-101, US-102, US-103 hiện có.
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; OpenAPI diff được rà.

## Kết quả

- PR #325. `GET /products` gồm Sản phẩm chỉ May đo và Bộ vest. Giá danh sách (lọc `minPrice`/`maxPrice`, sắp giá, `minPrice`, `maxPrice`, `minRegularPrice`, `maxDiscountPercent`) là Giá áp dụng thấp nhất của Hàng có sẵn đang bán (Bộ vest: tổng các món bán được, cần Áo vest và Quần âu), không có thì Giá từ, giảm 0 (Q1). Sản phẩm không có giá nào không hiện.
- Lọc size/màu chỉ giữ Sản phẩm có Biến thể ACTIVE khớp của chính nó khi bật Hàng có sẵn: Sản phẩm chỉ May đo, Sản phẩm tắt Hàng có sẵn và Bộ vest bị loại (Q2, Q5). `onSale`, `discount_desc` của Bộ vest lấy từ Biến thể các món (Q8).
- Mục danh sách trả `readyToWear.minPrice`, `maxPrice`, `inStock` thật như chi tiết, tồn đọc một lần mỗi trang; Hàng có sẵn tắt thì `null`. `StorefrontProductListService` nhận `findAll` từ `ProductService`.
- Contract: kiểu không đổi, giá trị đổi (ghi ở PR mục Breaking Changes); không migration.
- Kiểm: unit 802/802, e2e 537 passed / 6 skipped, TC-LIST-001..005. Báo cáo giao Ticket: `.delivery/tickets/122-storefront-offering-listing/`.

Còn lại:

- Sắp xếp bán chạy (BR-CAT-12) chưa có (Q3); khi làm, dùng `productSearchSql` để tự gồm Sản phẩm chỉ May đo.
- CTE giá quét mọi Biến thể ACTIVE mỗi request; đo khi catalog lớn.
