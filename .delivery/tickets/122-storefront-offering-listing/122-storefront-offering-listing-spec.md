# 122-storefront-offering-listing: Danh sách, tìm kiếm và bộ lọc Storefront cho Phương thức bán — Spec

|  |  |
| --- | --- |
| Ticket | [122-storefront-offering-listing](../../../docs/supporting/plan/tasks/done/122-storefront-offering-listing.md) |
| Linked docs | BR-CAT-08, 12, 13, 27; US-101 AC4; US-102 AC6; US-103; map product-offerings 09 (snapshot `.delivery/122-storefront-offering-listing/sources/`) |
| API contract | `docs/openapi/openapi.json` (sinh từ code) |
| External status | — |

## 1. What the ticket does

`GET /products` hôm nay chỉ gồm Sản phẩm có Biến thể `ACTIVE` (JOIN trong `productSearchSql`), nên Sản phẩm chỉ May đo và Bộ vest không hiện; khối `readyToWear` của mục danh sách luôn `null` (giá trị giữ chỗ từ PR #318). Ticket đưa hai loại này vào danh sách, tìm kiếm, lọc và sắp giá theo BR-CAT-27, và trả giá, còn hàng thật cho `readyToWear` như chi tiết. Storefront chỉ đọc. Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Danh sách và tìm kiếm công khai gồm cả Sản phẩm chỉ có May đo; mục đó hiện Giá từ (BR-CAT-27, US-101 AC4, US-103 AC5) | local | Storefront hiện "Giá từ" | điều kiện có mặt và giá danh sách trong `productSearchSql` | catalog/product storefront | — |
| AC02 | Lọc theo size hoặc màu loại Sản phẩm chỉ có May đo (BR-CAT-27, US-102 AC6) | local | — | bộ lọc size/màu chỉ khớp Biến thể đang bán | catalog/product storefront | — |
| AC03 | Lọc và sắp theo giá dùng Giá từ cho Sản phẩm chỉ có May đo, Giá áp dụng cho Sản phẩm có Hàng có sẵn (BR-CAT-27, US-102 AC3, AC6) | local | — | một cột giá danh sách cho lọc, sắp | catalog/product storefront | — |
| AC04 | Mục danh sách có `readyToWear` (khoảng Giá áp dụng, còn hàng) và `bespoke` (`priceFrom`) cùng hình dạng chi tiết; `minPrice`, `maxPrice`, `inStock` thật, Hàng có sẵn tắt thì `null` (ticket, BR-CAT-08) | local | Storefront đọc | nạp giá, tồn theo trang | catalog/product storefront | — |
| AC05 | Bộ vest vào danh sách, tìm kiếm; giá là tổng Giá áp dụng của các món như chi tiết (ticket 83 Q7, BR-CAT-26.4) | local | — | giá Bộ vest từ các món trong SQL | catalog/product storefront | — |
| AC06 | Không hồi quy US-101, US-102, US-103 hiện có | local | — | e2e cũ của danh sách vẫn đạt | test/storefront/catalog | — |
| AC07 | Cập nhật OpenAPI Contract (rà phá vỡ); `lint`, `typecheck`, `test`, `test:e2e` đạt | local | CMS, Storefront đọc Contract | `openapi:write`, cổng verify | docs/openapi | — |

To code: AC01–AC07. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET /products` | changed | Không đổi query. Mục mới: Sản phẩm chỉ May đo, Bộ vest. `readyToWear.minPrice/maxPrice/inStock` có giá trị thật. `minPrice`, `maxPrice`, `minRegularPrice`, `maxDiscountPercent` thành giá danh sách (Q1). Kiểu không đổi, giá trị đổi: ghi trong PR | AC01–AC05 |

New errors to handle: không có.

## 4. Screens / modules

- `data/product-search.query.ts`: thay JOIN Biến thể bằng giá Hàng có sẵn của từng Sản phẩm (Biến thể `ACTIVE` khi bật Hàng có sẵn; Bộ vest: tổng các món đang bán) rồi giá danh sách = giá đó, không có thì Giá từ khi bật May đo; Sản phẩm không có giá nào không hiện.
- `services/product.service.ts` `findAll`: nạp tồn theo trang (một lần gọi `InventoryService`), dựng `readyToWear` như chi tiết.
- Size/màu, `onSale`, `discount_desc` chỉ dựa trên Biến thể đang bán của Hàng có sẵn.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01, AC03 | `minPrice`, `maxPrice`, `minRegularPrice`, `maxDiscountPercent` của mục chỉ May đo | = Giá từ, giảm 0 / nullable | = giá danh sách: Giá từ (giảm 0); kiểu giữ `number`, không phá client | = Giá từ, giảm 0 | user G1, 2026-12-20 | no |
| Q2 | AC02, AC05 | Lọc size/màu với Bộ vest (không có Biến thể riêng) | loại như chỉ May đo / khớp khi một món có size, màu đó | Loại: lọc theo Biến thể của chính Sản phẩm; Storefront chọn size ở chi tiết từng món | loại Bộ vest | user G1, 2026-12-20 | no |
| Q3 | — | Sắp xếp bán chạy (BR-CAT-12) chưa có: Ticket 19 để lại | làm ở ticket này / ngoài phạm vi | Ngoài phạm vi; khi làm, bán chạy dùng cùng `productSearchSql` nên tự gồm Sản phẩm chỉ May đo | ngoài phạm vi | user G1, 2026-12-20 | no |
| Q4 | AC01, AC03 | Bật Hàng có sẵn nhưng không còn Biến thể `ACTIVE` (May đo vẫn hợp lệ) | giá Hàng có sẵn / Giá từ | Giá từ, `readyToWear.minPrice` null như chi tiết | Giá từ | default: chi tiết là chuẩn (ticket: cùng hình dạng chi tiết) | no |
| Q5 | AC02, AC03 | Hàng có sẵn tắt nhưng còn Biến thể `ACTIVE` | tính Biến thể / bỏ qua | Bỏ qua như chi tiết (Hàng có sẵn tắt thì không bán Biến thể) | bỏ qua | default: chi tiết `product.service.ts:107` | no |
| Q6 | AC03 | Sản phẩm có cả hai Phương thức bán | Giá áp dụng / Giá từ / thấp hơn | Giá áp dụng | Giá áp dụng | BR-CAT-27 | no |
| Q7 | AC04, AC05 | `inStock`, giá của Bộ vest trong danh sách | như chi tiết / khác | Như chi tiết: món đang bán (`isReadyToWearSellable`), cần Áo vest và Quần âu; tổng min, max; còn hàng khi mọi món còn | như chi tiết | default: ticket 83 Q3, Q8 | no |
| Q8 | AC03 | `onSale`, `discount_desc`, `minRegularPrice` của Bộ vest | từ Biến thể các món / không áp dụng | Từ Biến thể các món đang bán; `minRegularPrice` là tổng Giá bán thấp nhất | từ Biến thể các món | user G1, 2026-12-20 | no |
| Q9 | AC07 | Contract đổi giá trị, kiểu giữ nguyên | Breaking / không | Không phá kiểu; ghi trong PR mục Breaking Changes để CMS, Storefront biết giá trị đổi | ghi trong PR | ticket mục Việc cần làm | no |

New glossary terms: none.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
