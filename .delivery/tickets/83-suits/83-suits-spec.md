# 83-suits: Bộ vest liên kết Áo vest, Quần âu và Gile — Spec

|  |  |
| --- | --- |
| Ticket | [83-suits](../../../docs/supporting/plan/tasks/done/83-suits.md) |
| Linked docs | ADR 0020; BR-CAT-06, 20, 26, 28, 29; US-808, US-104 AC5; map product-offerings 04, 05 (snapshot `.delivery/83-suits/sources/`) |
| API contract | `docs/openapi/openapi.json` (sinh từ code) |
| External status | — |

## 1. What the ticket does

Sản phẩm Loại trang phục Bộ vest không có Biến thể; Hàng có sẵn của nó liên kết Áo vest, Quần âu và tối đa một Gile cùng Giới tính, hợp lệ khi Áo vest và Quần âu đều `active` với Hàng có sẵn hợp lệ. Thao tác trên một món không được làm Bộ vest `active` mất Phương thức bán hợp lệ cuối. Storefront đọc các món trong chi tiết Bộ vest rồi thêm từng Biến thể bằng API Giỏ hàng cũ; Giỏ hàng, Tính thử, Đơn hàng không đổi. Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Bộ vest không có Biến thể riêng; liên kết đúng một Áo vest, một Quần âu, tối đa một Gile cùng Giới tính; từ chối sai loại, sai số lượng, khác Giới tính, thêm Biến thể (BR-CAT-26.1, 26.2, US-808 AC1) | local | — | bảng `suit_components`, luật liên kết, chặn Biến thể | catalog/product | — |
| AC02 | Hàng có sẵn Bộ vest hợp lệ khi Áo vest và Quần âu đều `active` với Hàng có sẵn hợp lệ; không đòi cân nặng, Biến thể (BR-CAT-06, 20.2, 26.3, US-808 AC2) | local | — | nhánh Bộ vest trong `product-offering.rules.ts` | catalog/product | — |
| AC03 | Lưu Nháp khi chưa đủ liên kết; liên kết đã nhập vẫn đúng loại, Giới tính; đăng bán cần Hàng có sẵn hoặc May đo hợp lệ và ≥ 3 ảnh của chính Bộ vest (BR-CAT-28.2, 28.3, 20.4, 29.1, 29.2) | local | — | luật đăng bán hiện có + điều kiện AC02 | catalog/product | — |
| AC04 | Archive món, tắt Hàng có sẵn của món, archive Biến thể cuối của món bị từ chối nếu làm Bộ vest `active` mất Phương thức bán hợp lệ cuối; còn May đo hợp lệ thì cho (BR-CAT-20.5) | local | — | kiểm Bộ vest dùng món sau mỗi lần ghi | catalog/product | — |
| AC05 | May đo của Bộ vest dùng Giá từ và danh sách Vải như Sản phẩm khác (BR-CAT-20.3, 25.1) | local | — | đã có từ ticket 80, 81; chỉ test | catalog/product | — |
| AC06 | API Admin liên kết các món; chi tiết công khai trả các món kèm Biến thể, Giá áp dụng, tồn kho từng món (US-104 AC5) | local | Storefront đọc | `PUT …/suit-components`, khối `suitComponents` | Admin, Storefront detail | — |
| AC07 | Giỏ hàng, Tính thử, Đơn hàng không đổi; thêm từng Biến thể của các món, đặt COD, tồn kho trừ theo từng Biến thể; không giảm theo bộ (BR-CAT-26.4, 26.5, ADR 0020) | local | — | chỉ e2e | cart, checkout | — |
| AC08 | OpenAPI Contract cập nhật; `lint`, `typecheck`, `test`, `test:e2e` đạt; `prisma migrate diff` rỗng | local | CMS, Storefront đọc Contract | `openapi:write`, cổng verify | docs/openapi | — |

To code: AC01–AC08. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `PUT /admin/products/:id/suit-components` | new | `{ productIds: uuid[] }` (≤ 3) thay cả danh sách; trả `{ components: [{ garmentType, productId }] }` | AC01, AC03, AC04 |
| `GET /admin/products/:id` | changed | + `suitComponents: [{ garmentType, productId }]` (`[]` khi không phải Bộ vest) | AC06 |
| `POST /admin/products/:id/variants` | changed | 400 khi Sản phẩm là Bộ vest | AC01 |
| `PATCH /admin/products/:id` | changed | 400: đổi Loại trang phục/Giới tính của món đang liên kết, hoặc của Bộ vest có liên kết; đổi sang Bộ vest khi có Biến thể; mọi thao tác làm Bộ vest `active` mất Phương thức bán hợp lệ | AC01, AC04 |
| `POST /admin/products/:id/archive`, `PATCH …/variants/:vid` (archive) | changed | 400 khi làm Bộ vest `active` dùng món mất Phương thức bán hợp lệ cuối | AC04 |
| `GET /products/:id`, `/products/slug/:slug` | changed | + `suitComponents` (xem Q2); `readyToWear` của Bộ vest tính từ các món | AC06 |

New errors to handle: 400 `InvalidInputError` (như Q2 ticket 80) cho mọi vi phạm luật liên kết và BR-CAT-20.5.

## 4. Screens / modules

- prisma: migration tạo `suit_components (suit_id, garment_type, component_id)`, PK `(suit_id, garment_type)`, CHECK loại ∈ Áo vest/Quần âu/Gile, FK Bộ vest Cascade, món Restrict.
- catalog/product: luật thuần `models/suit.rules.ts`; `publishCounts` nạp trạng thái các món khi Bộ vest bật Hàng có sẵn; service Admin mới cho liên kết và kiểm dây chuyền; storefront nạp các món.
- Thứ tự khoá: món rồi Bộ vest (PUT khoá các món `FOR SHARE` trước, rồi Bộ vest `FOR UPDATE`; thao tác trên món khoá món rồi Bộ vest).

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01, AC06 | Hình dạng API liên kết | PUT danh sách id / PUT theo ô jacketId… | `PUT …/suit-components { productIds }`, loại suy từ Loại trang phục của món; bắt được sai số lượng | PUT productIds | user G1, 2026-12-19 | no |
| Q2 | AC06 | Hình dạng `suitComponents` công khai | — | Mỗi món: `garmentType`, id, tên, slug, `readyToWear`, Biến thể ACTIVE kèm Giá áp dụng và `inStock` | như đề xuất, inStock boolean | user G1, 2026-12-19 | no |
| Q3 | AC06 | `readyToWear` của Bộ vest trên Storefront | null / tổng các món | min = tổng min các món đang bán, max = tổng max; `inStock` khi mọi món đang bán còn hàng | tổng min/max các món | user G1, 2026-12-19 | no |
| Q4 | AC02, AC06 | Gile không `active` hay Hàng có sẵn không hợp lệ | chặn / bỏ qua | Không ảnh hưởng hợp lệ; Storefront ẩn món đó; archive Gile không bị chặn | Gile không ảnh hưởng hợp lệ | user G1, 2026-12-19 | no |
| Q5 | AC01 | Đổi Loại trang phục, Giới tính sau khi liên kết | cho / chặn | Chặn với món đang liên kết và Bộ vest có liên kết; chặn đổi sang Bộ vest khi đã có Biến thể | chặn | user G1, 2026-12-19 | no |
| Q6 | AC03 | Liên kết món Nháp hay đã archive | cho / chặn | Cho; hợp lệ chỉ kiểm khi đăng bán và khi Bộ vest `active` | cho | user G1, 2026-12-19 | no |
| Q7 | AC06 | Danh sách, tìm kiếm Storefront có Bộ vest | ticket này / ticket 122 | Ticket 122 (đang lo danh sách cho Sản phẩm không Biến thể); ghi một dòng vào ticket 122 | ticket 122 | user G1, 2026-12-19 | no |
| Q8 | AC06 | Khi Hàng có sẵn Bộ vest tắt hoặc không hợp lệ | — | `suitComponents: []`, như Sản phẩm thường trả `variants: []` khi tắt | `[]` | default: sibling, `ProductService.findDetail` | no |
| Q9 | AC04 | Thao tác nào trên món được kiểm | 3 thao tác ticket nêu / mọi thao tác đổi điều kiện | Mọi lần ghi đổi điều kiện Hàng có sẵn của món (cả cân nặng, Phom) | mọi thao tác | default: BR-CAT-20.5 "một thao tác" | no |
| Q10 | AC01 | Bộ vest cũ đã có Biến thể | migration / giữ | Giữ; chỉ chặn thêm mới (chưa có dữ liệu Bộ vest trước ticket này) | giữ | default: BR-CAT-29.4 không dọn hàng loạt | no |
| Q11 | AC01 | Mã lỗi | 400 / 409 | 400 `InvalidInputError` | 400 | default: sibling, ticket 80 Q2 | no |

New glossary terms: none (Bộ vest, Áo vest, Quần âu, Gile đã có).
