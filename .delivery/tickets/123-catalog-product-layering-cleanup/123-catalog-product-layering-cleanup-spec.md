# 123-catalog-product-layering-cleanup: Dọn tầng và trùng lặp trong feature Product của Catalog — Spec

|  |  |
| --- | --- |
| Ticket | [123](../../../docs/supporting/plan/tasks/done/123-catalog-product-layering-cleanup.md) |
| Linked docs | module-architecture-conventions §2, §3, §6; ADR 0029; ADR 0033; 04-data-flows.md / — |
| API contract | [openapi.json](../../../docs/openapi/openapi.json) / không đổi |
| External status | — |

## 1. What the ticket does

Dọn tầng và trùng lặp trong `src/modules/catalog/product/` mà không đổi hành vi, API hay response (`chore`). Lần giao trước (PR #320, nhánh `chore/123-catalog-product-layering-cleanup`) viết trước Ticket 81, 83, 122 và conflict ở hơn 13 file, nên lần này làm lại trên `dev` (2e762389), dùng PR #320 làm tham khảo. So với lúc viết Ticket: kiểm điều kiện đăng bán lặp ở 4 service (thêm Vải, Bộ vest), `lockProduct` được gọi ở 6 service, `ProductService` còn dùng mapper của Vải và Kiểu ve/cổ.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Service trả DTO: `services/` không import hay trả DTO/Presentation mapper; controller gọi mapper | local | — | `AdminProductService`, `ProductService`, `AdminProductVariantService`, `AdminProductImageService` trả kiểu thuần; controller `admin/`, `storefront/` gọi mapper | catalog/product | — |
| AC02 | `ready-to-wear-stats.util.ts` đặt sai chỗ: chuyển vào service, `ReadyToWearStats` vào `models/` | local | — | Service nhỏ trong `services/` gọi `InventoryService`; kiểu vào `models/` | catalog/product | — |
| AC03 | Siết `scripts/check-conventions.ts`: bỏ `util` khỏi `services/` (rà `controllers/`), thêm test | local | — | Regex `checkFileNames` + test trong `scripts/check-conventions.spec.ts` | scripts | — |
| AC04 | Gom kiểm điều kiện đăng bán (đếm rồi `isPublishable`/`assertPublishable`) về một chỗ | local | — | Một chỗ cho `{ ...x, ...publishCounts(x) }` rồi kiểm; giữ nguyên hành vi | catalog/product | — |
| AC05 | Kiểu input: dùng `keyof OfferingColumns` trong `Omit` | local | — | `CreateProductInput`, `UpdateProductInput` | catalog/product | — |
| AC06 | Tên file: `product-offering-input.rules.ts` không chứa luật; đổi tên cùng spec | local | — | `git mv` file và spec, sửa import | catalog/product | — |
| AC07 | Export thừa: bỏ `export` của `toBespoke` | local | — | `api/mappers/product-offering.mapper.ts` | catalog/product | — |
| AC08 | Khoá dòng: ghi thứ tự khoá vào 04-data-flows.md; dùng `{ lockForUpdate: true }` hoặc ghi lý do giữ | local | — | Ghi thứ tự khoá; đổi `lockProduct`/`lockVariant` theo Q2 | catalog/product, docs | — |
| AC09 | Không đổi hành vi: test hiện có đạt, không sửa assertion; `openapi.json` không đổi; lint, typecheck, test, e2e, conventions, boundaries đạt | local | — | Chạy đủ gate; so `openapi.json` | toàn repo | — |

To code: AC01–AC09. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| Không operation nào | Không | Không; `docs/openapi/openapi.json` giữ nguyên | AC09 |

New errors to handle: không.

## 4. Screens / modules

Refactor backend trong `src/modules/catalog/product/` (services, controllers, mappers, models, data), `catalog.module.ts`, `scripts/check-conventions.ts` và `docs/canonical/architecture/04-data-flows.md`. Không đổi màn hình, route hay Contract.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC04 | Chính sách Q7 cho Sản phẩm ACTIVE cũ thiếu điều kiện ở PATCH, archive Biến thể, xoá ảnh | Giữ hành vi hiện tại; đổi thành một chính sách | Giữ hành vi hiện tại cho cả ba: Ticket là chore, ticket ghi đổi hành vi là việc riêng | Giữ hành vi hiện tại cho cả ba thao tác | user G1 PR #320, 2026-12-18; default: sibling answers carry over | no |
| Q2 | AC08 | Đổi sang `{ lockForUpdate: true }` hay giữ `lockProduct`/`lockVariant` kèm lý do | Đổi sang `lockForUpdate`; giữ hàm riêng, ghi lý do | Đổi: `findById`/`findVariant` nhận `{ lockForUpdate: true }` như §6 | Đổi sang `{ lockForUpdate: true }` | user G1 PR #320, 2026-12-18; default: sibling answers carry over | no |
| Q3 | AC04 | Gom cả kiểm đăng bán ở `AdminProductFabricService`, `AdminSuitService` (thêm sau Ticket viết, cùng mẫu) | Chỉ Sản phẩm và Biến thể như ticket; cả 4 service | Cả 4 service: cùng đoạn lặp, ticket đòi "gom về một chỗ" | Cả 4 service | user G1, 2026-12-20 | no |
| Q4 | AC08 | Ghi những thứ tự khoá nào vào 04-data-flows.md | Hai thứ tự ticket nêu; mọi thứ tự khoá của Sản phẩm (thêm Vải, Bộ vest) | Mọi thứ tự của Sản phẩm: Vải, Bộ vest dùng cùng khoá dòng `products` | Mọi thứ tự khoá của Sản phẩm | user G1, 2026-12-20 | no |
| Q5 | AC01 | `ProductService` gọi mapper của feature Vải, Kiểu ve/cổ (thêm ở Ticket 81) | Chuyển sang controller như mapper Product; để nguyên | Chuyển sang controller: §3 cấm service gọi Presentation mapper, không riêng mapper Product | Chuyển sang controller | user G1, 2026-12-20 | no |

New glossary terms: không.

## 6. Plan (lite mode only)

Mode: full; xem plan.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
