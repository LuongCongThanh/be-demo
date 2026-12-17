# 79-garment-type-fit-gender-size-charts: Loại trang phục, Phom, luật Giới tính và Bảng số đo — Spec

| | |
| --- | --- |
| Ticket | [79-garment-type-fit-gender-size-charts](../../../docs/supporting/plan/tasks/done/79-garment-type-fit-gender-size-charts.md) |
| Linked docs | BR-CAT-14, 22, 23, 28 (`04-business-rules.md`, 4c0a33ba28fd); US-802 AC5, US-806 (`03-user-stories.md`, 780773056e56) |
| API contract | `docs/openapi/openapi.json` (sinh từ code) |
| External status | — |

## 1. What the ticket does

Sản phẩm có thêm Loại trang phục và Phom, cả hai trống được. Sản phẩm có Loại trang phục chỉ nhận Giới tính Nam hoặc Nữ. Sản phẩm `active` có Loại trang phục khác Bộ vest phải có Phom; Nháp thì không cần. Admin quản lý Bảng số đo theo từng cặp Loại trang phục × Giới tính; Người mua đọc Bảng số đo của một Sản phẩm. Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Sản phẩm có Loại trang phục và Phom, hai cột nullable; Sản phẩm cũ sau migration giữ nguyên dữ liệu, hai trường trống | local | — | Enum `GarmentType`, `Fit`; cột `products.garment_type`, `products.fit` | `prisma/`, `catalog/product` | — |
| AC02 | API Admin tạo/sửa nhận và trả hai trường; Unisex hoặc Trẻ em với Loại trang phục trả 400 | local | — | DTO, service, luật thuần ở `models/` | `catalog/product` | — |
| AC03 | Nháp thiếu Phom được; Phom phải thuộc danh sách; đăng bán Hàng có sẵn có Loại trang phục (trừ Bộ vest) thiếu Phom bị từ chối | local | — | Kiểm khi trạng thái sau thao tác là `ACTIVE` (update `status`, `unarchive`, sửa Sản phẩm đang `ACTIVE`) | `catalog/product` | — |
| AC04 | Response Sản phẩm công khai trả Loại trang phục và Phom; OpenAPI chỉ thêm trường | local | — | `ProductResponseDto` dùng chung | `catalog/product` | — |
| AC05 | Mỗi cặp Loại trang phục × Giới tính (Nam, Nữ) một Bảng số đo, trừ Bộ vest; hàng là size, cột cố định theo Loại trang phục, cm bội 0,5; Admin đọc và sửa, Staff không sửa; size đã ẩn giữ dòng cũ | local | — | Feature `catalog/size-chart`, bảng `size_chart_values` | `catalog/size-chart` | — |
| AC06 | API công khai đọc Bảng số đo theo Loại trang phục và Giới tính của một Sản phẩm | local | — | `GET /products/:id/size-chart` | `catalog/size-chart` | — |
| AC07 | Danh sách cột ghi vào BR-CAT-23; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng | local | — | Docs + gate | toàn repo | — |

To code: AC01–AC07. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /admin/products`, `PATCH /admin/products/:id` | changed | + `garmentType?`, `fit?` (enum, nullable); response + 2 trường | AC02, AC03 |
| `PATCH /admin/products/:id` (`status: ACTIVE`), `POST …/unarchive` | changed | 400 khi thiếu Phom | AC03 |
| `GET /products`, `/products/:id`, `/products/slug/:slug` | changed | response + `garmentType`, `fit` | AC04 |
| `GET /admin/size-charts/:garmentType/:gender` | new | `{ garmentType, gender, columns[], rows[{ sizeId, code, name, isHidden, values }] }` | AC05 |
| `PUT /admin/size-charts/:garmentType/:gender/sizes/:sizeId` | new | body `{ values: { CHEST: 96.5, … } }` đủ cột; trả bảng | AC05 |
| `DELETE /admin/size-charts/:garmentType/:gender/sizes/:sizeId` | new | 204 | AC05 |
| `GET /products/:id/size-chart` | new | như bảng Admin, bỏ size ẩn và `isHidden` | AC06 |

New errors: 400 Giới tính sai với Loại trang phục, thiếu Phom khi `ACTIVE`, giá trị không dương / không bội 0,5 / thiếu hoặc thừa cột, `SUIT` hay Giới tính khác Nam/Nữ ở Bảng số đo; 404 size hoặc Sản phẩm không có; 403 Staff sửa.

## 4. Screens / modules

- Cột (Q1): Áo vest `CHEST, WAIST, SHOULDER_WIDTH, SLEEVE_LENGTH`; Quần âu `WAIST, HIP, INSEAM`; Gile `CHEST, WAIST`; Sơ mi `NECK, CHEST, WAIST, SLEEVE_LENGTH`. Nam và Nữ cùng cột.
- Lưu mỗi ô một hàng, giá trị theo mm (`value_mm % 5 = 0`, CHECK), trả về cm.
- `size_chart_values` còn có CHECK `garment_type <> 'SUIT'` và `gender IN ('MEN','WOMEN')`: DB chặn bảng cho Bộ vest và cho Giới tính khác Nam/Nữ (BR-CAT-23).
- `create` hôm nay luôn tạo `DRAFT`; Sản phẩm thành `ACTIVE` qua `PATCH status` hoặc `unarchive`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC05 | Cột số đo mỗi Loại trang phục | bộ gọn / bộ đầy đủ phiếu đo | Bộ gọn | Bộ gọn (mục 4), Nam = Nữ | user, 2026-12-17 | yes: BR-CAT-23 |
| Q2 | AC02 | Mã enum | tiếng Anh theo GLOSSARY | `JACKET, TROUSERS, WAISTCOAT, SHIRT, SUIT`; `SLIM, REGULAR, LOOSE` | như đề xuất | default: GLOSSARY.md | no |
| Q3 | AC02 | "Nam hoặc Nữ" | enum `Gender` | `MEN`, `WOMEN` | `MEN`, `WOMEN` | default: enum hiện có | no |
| Q4 | AC03 | Sửa Sản phẩm `ACTIVE` làm mất Phom | cho / chặn | Chặn 400: Sản phẩm `ACTIVE` luôn hợp lệ | Chặn 400 | user, 2026-12-17 | no |
| Q5 | AC05 | Quyền | quyền mới / dùng quyền product-option | `CATALOG_PRODUCT_OPTION_VIEW` đọc, `_MANAGE` sửa (Staff đọc, không sửa) | Quyền product-option | user, 2026-12-17 | no |
| Q6 | AC05 | Sửa bảng | thay cả bảng / từng dòng size | Từng dòng: PUT/DELETE theo size; size ẩn vẫn sửa được, dòng cũ giữ | Từng dòng size | user, 2026-12-17 | no |
| Q7 | AC06 | Sản phẩm không có Loại trang phục hoặc Bộ vest | 404 / bảng rỗng | 404; bảng chưa có dòng → 200 `rows: []` | 404; bảng rỗng 200 | user G1, 2026-12-17 | no |
| Q8 | AC05 | Trần giá trị số đo | không trần / trần | 1000 cm, vượt → 400 (chặn tràn int) | 1000 cm | default: chống tràn cột int, review 2026-12-17 | no |

New glossary terms: none (`GarmentType`, `Fit`, `SizeChart` đã có).

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
