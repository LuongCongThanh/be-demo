# 123-catalog-product-layering-cleanup: Dọn tầng và trùng lặp trong feature Product của Catalog — Spec

|  |  |
| --- | --- |
| Ticket | [123](../../../docs/supporting/plan/tasks/done/123-catalog-product-layering-cleanup.md) |
| Linked docs | module-architecture-conventions; ADR 0029; ADR 0033; Ticket 80; Ticket 122 / — |
| API contract | [openapi.json](../../../docs/openapi/openapi.json) / không đổi |
| External status | — |

## 1. What the ticket does

Ticket 123 dọn kiến trúc và trùng lặp trong feature `catalog/product` sau Ticket 80 mà không đổi hành vi, API hoặc response. Nó chuyển lớp service về Application Result, gom logic publish-state, siết quy tắc tên file và làm rõ thứ tự khoá dòng Sản phẩm/Biến thể. Các thay đổi Storefront listing và chính sách Sản phẩm ACTIVE cũ thuộc ngoài phạm vi.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Service không import hay trả DTO/Presentation mapper; controller gọi mapper cho hai service Product và các service Image/Variant liên quan. | local | — | Chuyển `AdminProductService`, `ProductService`, `AdminProductVariantService`, `AdminProductImageService` sang Application Result/thấp hơn; controller Admin/Storefront gọi mapper. | Catalog Back-office/Storefront | — |
| AC02 | `ready-to-wear-stats.util.ts` không nằm sai lớp/tên và không tự import kiểu từ mapper. | local | — | Đưa `ReadyToWearStats` vào `models/`, chuyển logic có I/O Inventory sang `services/` hoặc service chuyên trách. | Catalog Product detail | — |
| AC03 | Công cụ convention không nhận `.util.ts` như `.service.ts`/`.controller.ts` và chặn cả services/controllers. | local | — | Bỏ `util` khỏi regex `checkFileNames` cho `services/` và `controllers/`, thêm test cho luật. | scripts | — |
| AC04 | Gom kiểm điều kiện đăng bán lặp thành một chỗ. | local | — | Tái sử dụng một helper/application service cho đếm active variants và kiểm publishable; giữ chính sách hành vi hiện tại của Ticket 80. | Catalog Product/Variant | — |
| AC05 | Không liệt kê tay ba trường offering trong `CreateProductInput`/`UpdateProductInput`. | local | — | Dùng `keyof OfferingColumns` để tạo Omit. | Catalog Product DTO/Application | — |
| AC06 | File model input của offering có tên phản ánh nội dung không phải rules. | local | — | Đổi tên `product-offering-input.rules.ts` sang tên loại input/type và cập nhật import/test. | Catalog Product models | — |
| AC07 | `toBespoke` không export công khai nếu chỉ dùng trong chính mapper. | local | — | Bỏ `export` khỏi `toBespoke`; không đổi output. | Catalog Product mapper | — |
| AC08 | Ghi thứ tự khoá dữ liệu và tuân module-architecture convention cho lock. | local | — | Ghi thứ tự `products → category tree` và `products → product_variants` vào 04-data-flows.md; đổi sang `{ lockForUpdate: true }` theo convention hoặc ghi lý do giữ nếu đáp án G1 cho phép. | Catalog lock flow/repository | — |

To code: AC01–AC08. External: —.

### User-requested gate remediation

- Format all five files reported by `script:format`, including `.vscode/settings.json` and `.claude/settings.local.json`.
- Confirm Prisma is targeting the local `*_test` database, then deploy already-committed migrations only; do not seed or generate Prisma Client.
- Re-run the full verification gate and keep each check's recorded result truthful.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| Không có operation thay đổi | Không | Không; OpenAPI không đổi | Tất cả |

New errors to handle: không có.

## 4. Screens / modules

Đây là refactor backend trong feature `src/modules/catalog/product/`, script convention và tài liệu architecture. Không có màn hình, route hay contract thay đổi.

## 5. Questions and decisions

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC04 | Chính sách cho dữ liệu ACTIVE cũ thiếu điều kiện ở PATCH Product, archive Variant và xoá ảnh. | Giữ Q7/Hành vi patch hiện tại cho cả ba; áp Q7 nhất quán cho cả ba; thay đổi hành vi ở variant/image; thay đổi chung cho cả ba | Giữ hành vi hiện tại cho PATCH; không đổi hành vi variant/image vì ticket là chore | Giữ hành vi hiện tại cho cả ba thao tác; PATCH, archive Variant và xoá ảnh không đổi chính sách. | user G1, 2026-12-18 | no |
| Q2 | AC08 | Có dùng hợp đồng `{ lockForUpdate: true }` hay giữ hàm riêng lockProduct/lockVariant có lý do. | Đổi repository sang hợp đồng lockForUpdate; giữ hàm riêng và ghi lý do | Đổi sang `{ lockForUpdate: true }` theo §6/04-data-flows | Chấp nhận dùng { lockForUpdate: true } thay lockProduct/lockVariant, cập nhật thứ tự khoá. | user G1, 2026-12-18 | no |
| Q3 | — | Nên format chỉ file tracked hay cả năm file do `script:format` báo lỗi? | Chỉ file tracked; format cả năm file gồm local settings | Format cả năm file đã nêu để `format:check` xanh. | Format all five files, including both local settings files. | user, 2026-12-18 | no |
| Q4 | — | Có áp dụng migration pending lên DB local được cấu hình không? | Không ghi DB; chỉ deploy sau khi xác nhận là DB `*_test` | Chỉ deploy migration đã commit lên DB `*_test`, không seed/generate. | Deploy committed migrations only after confirming the configured database ends in _test; do not seed or generate Prisma Client. | user, 2026-12-18 | no |

New glossary terms: không có.

## 6. Plan (lite mode only)

Mode: full; không áp dụng section 6 lite.

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
