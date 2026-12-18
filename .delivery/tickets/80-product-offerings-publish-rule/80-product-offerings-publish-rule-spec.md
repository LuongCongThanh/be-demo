# 80-product-offerings-publish-rule: Phương thức bán Hàng có sẵn và May đo: điều kiện đăng bán và danh sách Storefront — Spec

|  |  |
| --- | --- |
| Ticket | [80-product-offerings-publish-rule](../../../docs/supporting/plan/tasks/todo/80-product-offerings-publish-rule.md) (gộp 84) |
| Linked docs | ADR 0019; BR-CAT-01, 02, 04–06, 08, 20–22, 27–29; US-101, 102, 802, 803; map product-offerings (snapshot `.delivery/80-product-offerings-publish-rule/sources/`) |
| API contract | `docs/openapi/openapi.json` (sinh từ code; Breaking Change) |
| External status | — |

## 1. What the ticket does

Sản phẩm có hai Phương thức bán bật/tắt: Hàng có sẵn và May đo (Giá từ). Backend kiểm BR-CAT-20 ở mọi thao tác làm Sản phẩm `active` mất điều kiện, và BR-CAT-29 (≥ 3 ảnh) khi sang `active`. Nháp chỉ cần dữ liệu tối thiểu (BR-CAT-28); cân nặng và màu của ảnh nullable. Storefront liệt kê cả Sản phẩm chỉ May đo (phần gộp 84). Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Hai Phương thức bán bật/tắt; May đo có Giá từ (VND > 0, Nháp được trống); trạng thái giữ `draft/active/archived` | local | — | cột + model + DTO | catalog/product | — |
| AC02 | BR-CAT-20 kiểm ở mọi thao tác: đổi trạng thái, tắt Phương thức bán, archive Biến thể cuối, xoá cân nặng, xoá Giá từ; gọi API trực tiếp cũng từ chối | local | — | luật thuần + gọi ở product/variant service | catalog/product | — |
| AC03 | Lưu Nháp (BR-CAT-28): tên, Danh mục, Giới tính, Loại trang phục nếu có, ≥ 1 Phương thức bán; giá trị đã nhập vẫn phải hợp lệ | local | — | DTO nới | Admin product | — |
| AC04 | Cân nặng nullable; cần cho Hàng có sẵn hợp lệ (BR-CAT-06) | local | — | schema, DTO, kiểu ở checkout | catalog, checkout | — |
| AC05 | `draft`/`archived` → `active` cần ≥ 3 ảnh của chính Sản phẩm, chung hoặc theo màu; không bắt 3 ảnh mỗi màu; hết tồn kho không chặn | local | — | luật BR-CAT-29 khi chuyển trạng thái | catalog/product | — |
| AC06 | Giữ ảnh cũ khi ngừng bán / mở bán lại; ảnh cũ vẫn được tính (BR-CAT-29.3) | local | — | test hồi quy | catalog/product | — |
| AC07 | Rà soát Sản phẩm cũ < 3 ảnh trước khi bật luật; giữ trạng thái; migration không ngừng bán hàng loạt (BR-CAT-29.4) | local | Vận hành bổ sung ảnh | script liệt kê chỉ đọc | scripts, docs | — |
| AC08 | `ProductImage.colorId` nullable: ảnh không màu là ảnh chung; một ảnh chính mỗi (Sản phẩm, màu) và một cho nhóm ảnh chung | local | — | schema, index, image service | catalog/product | — |
| AC09 | Nhãn "Hết hàng" (BR-CAT-08) chỉ xét Hàng có sẵn | local | — | `readyToWear.inStock` | Storefront | — |
| AC10 | Migration: mọi Sản phẩm hiện có bật Hàng có sẵn, tắt May đo; không đổi trạng thái | local | — | migration + test tích hợp | prisma | — |
| AC11 | API Admin bật/tắt, nhập Giá từ; response Admin và chi tiết công khai có `readyToWear`, `bespoke`; Biến thể có thể rỗng | local | — | DTO, mapper | Admin, Storefront | — |
| AC12 | Danh sách/tìm kiếm công khai gồm Sản phẩm chỉ May đo; lọc size/màu loại chúng; lọc/sắp xếp giá dùng Giá từ cho chỉ May đo, Giá áp dụng cho Hàng có sẵn; mỗi mục có hai khối như chi tiết | removed (PR sau, user 2026-12-18) | — | search query, DTO | Storefront list | — |
| AC13 | OpenAPI cập nhật, ghi Breaking Change trong PR | local | CMS, Storefront nâng Contract Version | sinh OpenAPI | docs/openapi | — |
| AC14 | lint, typecheck, test, test:e2e, `prisma migrate diff` rỗng; không hồi quy US-101/102/103 | local | — | cổng verify | — | — |

To code: AC01–AC11, AC13, AC14. External: —. AC12 tách sang PR sau (user, 2026-12-18).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /admin/products` | changed | + `readyToWear.enabled`, `bespoke.enabled`, `bespoke.priceFrom?`; `weightGrams` optional | AC01, AC03 |
| `PATCH /admin/products/:id` | changed | như trên; `weightGrams`, `bespoke.priceFrom` nhận `null` | AC02, AC04 |
| `POST /admin/products/:id/unarchive` | changed | kiểm BR-CAT-20, 29 | AC02, AC05 |
| `POST /admin/products/:id/variants/:variantId/archive` | changed | từ chối archive Biến thể cuối của `active` chỉ còn Hàng có sẵn | AC02 |
| ảnh `POST/PATCH /admin/products/:id/images…` | changed | `colorId` optional/nullable | AC08 |
| Response Sản phẩm Admin, `GET /products/:id`, `/products/slug/:slug` | changed (breaking) | + `readyToWear { enabled, minPrice, maxPrice, inStock }`, `bespoke { enabled, priceFrom }`; `weightGrams` nullable; `variants` có thể `[]` | AC09, AC11 |
| `GET /products` | changed (breaking) | mục có hai khối; gồm chỉ May đo | AC12 |

New errors to handle: 400 `InvalidInputError` khi vi phạm BR-CAT-20, 28, 29 (Q2).

## 4. Screens / modules

- catalog/product: model, rules (`product-offering.rules.ts` cạnh `product-garment.rules.ts`), admin product/variant/image service, storefront search.
- checkout: `weightGrams` của Biến thể mua được vẫn là số (Sản phẩm `active` có Hàng có sẵn luôn có cân nặng); chỉ đổi kiểu đọc.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC11 | Hình dạng hai khối | cờ `enabled` / `null` khi tắt | `readyToWear { enabled, minPrice, maxPrice, inStock }`, `bespoke { enabled, priceFrom }` | cờ `enabled` | user, 2026-12-18 | no |
| Q2 | AC02 | Mã lỗi vi phạm đăng bán | 400 / 409 | 400 như Q4 ticket 79 | 400 | user, 2026-12-18 | no |
| Q3 | AC03 | Nháp tắt cả hai Phương thức bán | luôn ≥ 1 / chỉ lúc tạo | Mọi Sản phẩm luôn bật ≥ 1; tắt cả hai → 400 | luôn ≥ 1 | user, 2026-12-18 | no |
| Q4 | AC07 | Công cụ rà soát | script / SQL trong docs | Script npm chỉ đọc liệt kê Sản phẩm `active`/`archived` < 3 ảnh | script | user, 2026-12-18 | no |
| Q5 | AC02 | May đo hợp lệ ở ticket này | Giá từ / Giá từ + Vải | Chỉ Giá từ; ticket 81 thêm Vải (BR-CAT-20.3) | chỉ Giá từ | default: ticket 80 mục 2 thắng | no |
| Q6 | AC05 | "3 ảnh khác nhau" | 3 dòng ảnh / 3 key khác | 3 dòng `product_images` của chính Sản phẩm | 3 dòng | default: BR-CAT-29.1 | no |
| Q7 | AC05 | Sửa Sản phẩm `active` cũ < 3 ảnh | chặn / cho | Cho; chỉ kiểm khi chuyển sang `active` | cho | default: BR-CAT-29.4 | no |
| Q8 | AC01 | Kiểu Giá từ | BigInt / Int | BigInt như `price` | BigInt | default: cột giá hiện có | no |
| Q9 | AC01 | Nơi lưu | cột trên `products` / bảng riêng | 3 cột trên `products` | cột | default: 1–1 với Sản phẩm | no |
| Q10 | AC12 | Giá khi bật cả hai | Giá áp dụng / min | Giá áp dụng (Hàng có sẵn) | Giá áp dụng | default: US-102 AC6 | no |
| Q11 | AC09 | Nguồn "còn hàng" | inventory | ≥ 1 Biến thể `active` có tồn > 0, qua `InventoryService` | inventory | default: catalog → inventory | no |
| Q12 | AC05 | Xoá ảnh làm Sản phẩm `active` còn < 3 | cho / chặn | Chặn 400, như BR-CAT-20.5 cho điều kiện đăng bán | Chặn 400 | user G1, 2026-12-18 | no |

New glossary terms: none (Phương thức bán, Hàng có sẵn, May đo, Giá từ đã có).

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
