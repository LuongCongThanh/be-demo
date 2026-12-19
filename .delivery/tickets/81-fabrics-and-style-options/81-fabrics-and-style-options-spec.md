# 81-fabrics-and-style-options: Vải, Kiểu ve, Kiểu cổ và danh sách Vải của mẫu May đo — Spec

|  |  |
| --- | --- |
| Ticket | [81-fabrics-and-style-options](../../../docs/supporting/plan/tasks/todo/81-fabrics-and-style-options.md) |
| Linked docs | BR-CAT-05, 11, 20, 24, 25, 28, 29; US-807, US-104 AC4; map product-offerings ticket 07 (snapshot `.delivery/81-fabrics-and-style-options/sources/`) |
| API contract | `docs/openapi/openapi.json` (sinh từ code) |
| External status | — |

## 1. What the ticket does

Admin quản lý ba danh mục tham chiếu mới: Vải (thuộc tính, một màu trong bảng màu, một ảnh), Kiểu ve, Kiểu cổ (tên, ảnh người mẫu); cả ba chỉ hiện/ẩn, mục đã dùng không xoá cứng. Mỗi Sản phẩm bật May đo có danh sách Vải; May đo hợp lệ cần thêm ít nhất một Vải đang hiện (BR-CAT-20.3), kiểm khi đăng bán và khi ẩn/gỡ Vải. Storefront lọc Vải và thấy tuỳ chọn May đo trong chi tiết Sản phẩm. Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Vải: thành phần, cấp Super (len), g/m, hoa văn, mùa, nhãn nguồn, một màu trong bảng màu, ảnh; không lưu số mét; Admin thêm/sửa (BR-CAT-24.1, 24.5, US-807 AC1) | local | — | bảng `fabrics`, API Admin, ảnh presign | catalog/fabric | — |
| AC02 | Kiểu ve, Kiểu cổ: tên, ảnh người mẫu mặc kiểu đó; Admin thêm/sửa (BR-CAT-25.3, 25.4, US-807 AC2) | local | — | hai bảng, API Admin, ảnh presign | catalog/bespoke-style | — |
| AC03 | Chỉ hiện/ẩn; mục đã dùng không xoá cứng; mục ẩn không hiện trên web, không chọn được mới, nơi đã dùng giữ nguyên (BR-CAT-24.3, 24.4, US-807 AC3) | local | — | cờ ẩn, DELETE từ chối khi đã dùng | catalog | — |
| AC04 | Mỗi Sản phẩm bật May đo có danh sách Vải chọn được; Admin quản lý (BR-CAT-25.2) | local | — | bảng `product_fabrics`, API Admin | catalog/product | — |
| AC05 | May đo hợp lệ khi có Giá từ và ≥ 1 Vải đang hiện; ẩn hoặc gỡ Vải làm Sản phẩm `active` mất Phương thức bán hợp lệ cuối thì từ chối (BR-CAT-20.3–20.5) | local | — | mở rộng `assertPublishable`, kiểm khi ẩn/gỡ | catalog/product | — |
| AC06 | Nháp được chưa có Vải; đăng bán chỉ May đo cần Giá từ, ≥ 1 Vải hiện, ≥ 3 ảnh Sản phẩm; ảnh Vải không tính; không cần Biến thể, cân nặng (BR-CAT-28.2, 28.4, 29.1, 29.2) | local | — | e2e luồng đăng bán | catalog/product | — |
| AC07 | API công khai: danh sách Vải đang hiện, lọc theo mùa, hoa văn, màu (BR-CAT-24.2) | local | — | `GET /fabrics` | Storefront | — |
| AC08 | Chi tiết Sản phẩm bật May đo trả tuỳ chọn theo BR-CAT-25.1 (vest, Bộ vest: Vải, Phom, Kiểu ve; Sơ mi: Vải, Phom, Kiểu cổ; Quần âu, Gile: Vải, Phom); không trả số mét (US-104 AC4) | local | — | khối `bespoke.options` | Storefront detail | — |
| AC09 | OpenAPI cập nhật (endpoint, trường mới) | local | CMS, Storefront đọc Contract | `openapi:write` | docs/openapi | — |
| AC10 | `lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng; OpenAPI diff được rà | local | — | cổng verify | — | — |

To code: AC01–AC10. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `GET/POST /admin/fabrics`, `GET/PATCH/DELETE /admin/fabrics/:id` | new | thuộc tính Q2, `colorId`, `isHidden`; list có Vải ẩn | AC01, AC03 |
| `POST /admin/fabrics/:id/image/presign`, `PATCH /admin/fabrics/:id/image` | new | như ảnh Danh mục: `storageKey` hoặc `null` | AC01 |
| `GET/POST /admin/lapel-styles`, `/admin/collar-styles` (+ `/:id` PATCH/DELETE, ảnh presign/PATCH) | new | `name`, `isHidden`, `imageUrl` | AC02, AC03 |
| `PUT /admin/products/:id/fabrics` | new | `{ fabricIds: uuid[] }` thay cả danh sách (Q6) | AC04, AC05 |
| `GET /admin/products/:id` | changed | + `bespoke.fabricIds` | AC04 |
| `PATCH /admin/fabrics/:id` `{ isHidden: true }` | new | 400 nếu làm Sản phẩm `active` mất Phương thức bán hợp lệ cuối | AC05 |
| `PATCH /admin/products/:id`, `POST …/unarchive`, variant archive | changed | May đo hợp lệ cần ≥ 1 Vải hiện | AC05, AC06 |
| `GET /fabrics?season=&pattern=&color=` | new | Vải đang hiện; `color` là mã màu (BR-CAT-11) | AC07 |
| `GET /products/:id`, `/products/slug/:slug` | changed | + `bespoke.options { fabrics, fits, lapelStyles?, collarStyles? }`, `null` khi May đo tắt | AC08 |

New errors to handle: 400 `InvalidInputError` khi vi phạm BR-CAT-20 (như Q2 ticket 80) hoặc chọn mới mục ẩn; 409 `ConflictError` khi xoá mục đã dùng (như xoá Danh mục).

## 4. Screens / modules

- catalog: feature mới `fabric` và `bespoke-style` (Kiểu ve, Kiểu cổ) theo bố cục của `product-option` / `size-chart`; ảnh theo `category` image (presign + PATCH).
- catalog/product: `product-offering.rules.ts` thêm số Vải đang hiện vào điều kiện May đo; chi tiết công khai nạp tuỳ chọn.
- prisma: một migration tạo `fabrics`, `lapel_styles`, `collar_styles`, `product_fabrics`, enum mùa, hoa văn, nhãn nguồn.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Vải không có tên trong BR-CAT-24.1 | tên / mã + tên | `code` duy nhất (như màu) + `name` | mã + tên | user G1, 2026-12-19 | no |
| Q2 | AC01 | Kiểu dữ liệu | — | thành phần text bắt buộc; Super int null (80–250); g/m int > 0; hoa văn, mùa, nhãn nguồn là enum | như đề xuất | user G1, 2026-12-19 | no |
| Q3 | AC01, AC07 | Giá trị hoa văn và mùa | enum cố định / Admin tự thêm | Hoa văn: SOLID, STRIPE, CHECK, HERRINGBONE, OTHER; Mùa: SPRING_SUMMER, AUTUMN_WINTER, ALL_SEASON | enum đề xuất | user G1, 2026-12-19 | no |
| Q4 | AC03 | Kiểu ve/cổ 'đã dùng' là gì | chưa gì tham chiếu / cấm xoá luôn | Chưa có tham chiếu (Yêu cầu tư vấn sau) → DELETE được; Vải đã dùng = nằm trong danh sách của một Sản phẩm | cho xoá Kiểu; Vải đã dùng 409 | user G1, 2026-12-19 | no |
| Q5 | AC01–AC04 | Quyền | quyền mới / dùng lại | Ba danh mục dùng `CATALOG_PRODUCT_OPTION_VIEW/MANAGE` (như size, màu); danh sách Vải dùng `CATALOG_PRODUCT_MANAGE` | dùng lại quyền | user G1, 2026-12-19 | no |
| Q6 | AC03 | Mã lỗi xoá mục đã dùng | 409 / 400 | 409 `ConflictError` | 409 | default: sibling, xoá Danh mục đang dùng | no |
| Q7 | AC04 | Cách sửa danh sách Vải | PUT thay cả / thêm-gỡ từng mục | `PUT /admin/products/:id/fabrics { fabricIds }` | PUT thay cả | default: danh sách nhỏ, một transaction | no |
| Q8 | AC03, AC04 | Vải ẩn trong PUT | — | Vải ẩn mới thêm → 400; Vải ẩn đã có trong danh sách giữ được | như đề xuất | default: BR-CAT-24.3 | no |
| Q9 | AC04 | Danh sách khi May đo tắt | cấm / cho | Cho sửa và giữ (chuẩn bị Nháp); công khai không trả | cho | default: BR-CAT-28.2 | no |
| Q10 | AC01 | Màu ẩn khi tạo/sửa Vải | cho / 400 | 400; Vải đã gắn màu đó giữ nguyên | 400 | default: BR-CAT-11, 28.3 | no |
| Q11 | AC01, AC02 | Ảnh bắt buộc? | bắt buộc / tuỳ chọn | Tuỳ chọn, tải sau khi tạo (presign + PATCH như Danh mục); `imageUrl` null | tuỳ chọn | default: luồng ảnh hai bước | no |
| Q12 | AC07 | Bộ lọc | — | `season`, `pattern`, `color` (mã màu), mỗi tham số một giá trị, kết hợp AND | như đề xuất | default: BR-CAT-11 lọc theo mã | no |
| Q13 | AC08 | Sản phẩm May đo không có Loại trang phục | — | `options` chỉ có `fabrics` | chỉ Vải | default: BR-CAT-25.1 không liệt kê | no |
| Q14 | AC08 | Phom và Vải trả về | — | `fits`: cả 3 Phom; `fabrics`: Vải đang hiện trong danh sách; Kiểu ve/cổ đang hiện | như đề xuất | default: BR-CAT-22, 24.3 | no |
| Q15 | AC02 | Bảng cho Kiểu ve, Kiểu cổ | hai bảng / một bảng `kind` | Một bảng `style_options(kind LAPEL/COLLAR)`, hai route Admin riêng | một bảng | user G1, 2026-12-19 | no |

New glossary terms: none (Vải, Kiểu ve, Kiểu cổ đã có).

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
