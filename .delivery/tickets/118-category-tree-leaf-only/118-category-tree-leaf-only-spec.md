# 118-category-tree-leaf-only: Cây Danh mục mặc định và chỉ gán Sản phẩm vào Danh mục lá — Spec

| | |
| --- | --- |
| Ticket | [118-category-tree-leaf-only](../../../docs/supporting/plan/tasks/todo/118-category-tree-leaf-only.md) |
| Linked docs | 04-business-rules.md BR-CAT-30–32.2 (sha 690dab6c0e1f) / 03-user-stories.md US-801 (sha ff7e1ea947c0) / 09-module-activity-flows.md §2 (sha accf1cde69dd) |
| API contract | `docs/openapi/openapi.json` (repo sinh ra) |
| External status | — |

## 1. What the ticket does

Admin chỉ được gán Sản phẩm trực tiếp vào Danh mục lá; Danh mục cha tổng hợp từ con. Hệ thống từ chối thêm/chuyển Danh mục con vào Danh mục đang có Sản phẩm, giữ quy tắc khi hai thao tác chạy đồng thời, có script rà soát dữ liệu cũ trước khi bật, và seed cây mặc định theo nhóm cửa hàng thực bán. Toàn bộ do backend này làm; chưa có lần giao trước (09-activity-flows §2: "code hiện tại chưa áp dụng").

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | API e2e: gán Sản phẩm vào cha trả 400, vào lá đang ẩn được; thêm/chuyển con vào Danh mục có Sản phẩm (mọi trạng thái) bị từ chối | local | — | Kiểm tra lá khi tạo/sửa Sản phẩm; kiểm tra "cha chưa có Sản phẩm" khi tạo/chuyển Danh mục | admin product, admin category | — |
| AC02 | Integration test: gán Sản phẩm và thêm con chạy đồng thời không để lại Sản phẩm gán trực tiếp vào cha | local | — | Khoá cây chung cho cả hai đường ghi; test race trên DB | product + category service | — |
| AC03 | Script rà soát chạy trên dữ liệu thật trước khi bật ràng buộc; kết quả rỗng được ghi vào PR | local | — | Script liệt kê Sản phẩm đang gán vào Danh mục cha, chỉ đọc | `scripts/` | — |
| AC04 | Seed mặc định khớp danh sách nhóm đã xác nhận | removed (tách sang ticket sau, Q7) | — | Seed cây mặc định, idempotent theo slug | `prisma/seed.ts` | — |
| AC05 | `npm run lint`, `typecheck`, `test`, `test:e2e` đạt; OpenAPI diff chỉ thêm lỗi mới, không phá | local | — | Khai báo response lỗi mới trong Swagger, cập nhật snapshot | toàn repo | — |

To code: AC01–AC03, AC05. External: —. AC04 tách ra, chờ PO ([gap](118-category-tree-leaf-only-gap.md)).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| `POST /admin/products` | changed | `categoryId` là Danh mục có con → 400 (mới) | AC01 |
| `PATCH /admin/products/:id` | changed | `categoryId` (khi có trong body) là Danh mục có con → 400 (mới) | AC01 |
| `POST /admin/categories` | changed | `parentId` là Danh mục có Sản phẩm gán trực tiếp → lỗi mới (Q1) | AC01 |
| `PATCH /admin/categories/:id` | changed | đổi `parentId` sang Danh mục có Sản phẩm → lỗi mới (Q1) | AC01 |

New errors to handle: 400 — "Product must be assigned to a leaf category" (gợi ý); 409 (Q1) — "Category has N product(s) — reassign them before adding subcategories". Response thành công không đổi.

## 4. Screens / modules

- **product (admin):** tạo/sửa chỉ nhận Danh mục lá; lá ẩn (kể cả tổ tiên ẩn) vẫn được, không đổi `status` Sản phẩm.
- **category (admin):** tạo con / chuyển cha bị chặn khi cha đích có Sản phẩm (draft/active/archived); không tự chuyển Sản phẩm. Xoá giữ nguyên (ADR 0001).
- Product chỉ import `category/application/category.service.ts` (boundary); kiểm tra lá đi qua service công khai đó.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Mã lỗi khi thêm/chuyển con vào Danh mục có Sản phẩm (AC chỉ ghi "bị từ chối") | 409 ConflictError / 400 InvalidInputError | 409, cùng mẫu `remove()` khi Danh mục còn Sản phẩm | 409 ConflictError | user G1, 2026-12-14 | no |
| Q2 | AC01 | Mã lỗi khi gán Sản phẩm vào cha | 400 | 400 InvalidInputError | 400 InvalidInputError | ticket AC01 | no |
| Q3 | AC01 | PATCH Sản phẩm không gửi `categoryId` mà đang ở cha (dữ liệu cũ) có bị chặn? | chặn / chỉ kiểm khi có `categoryId` | Chỉ kiểm khi body có `categoryId` | Chỉ kiểm khi body có `categoryId` | default: narrowest fix; AC03 dọn dữ liệu cũ | no |
| Q4 | AC02 | Cơ chế giữ quy tắc khi đồng thời | advisory lock cây sẵn có / trigger DB / SELECT FOR UPDATE | Tạo/sửa Sản phẩm lấy `acquireCategoryTreeWriteLock` trong giao dịch rồi kiểm lá | Advisory lock cây dùng chung cho gán Sản phẩm; ghi ADR 0033 | user G1, 2026-12-14 | ADR đề xuất |
| Q5 | AC03 | "Dữ liệu thật" là DB nào | local PG / staging-prod do người chạy | Script chạy local trong PR; bạn chạy trên DB thật, dán kết quả vào PR | Chạy local trong PR; người dùng chạy trên DB thật, dán kết quả vào PR | user G1, 2026-12-14 | no |
| Q6 | AC03 | "Bật ràng buộc" là cờ cấu hình hay deploy | không cờ (deploy = bật) / env flag | Không cờ: ràng buộc nằm trong code, script chạy trước khi deploy | Không cờ: deploy code = bật ràng buộc | user G1, 2026-12-14 | no |
| Q7 | AC04 | Không nguồn nào có "danh sách nhóm đã xác nhận" (report §351: đang chờ xác nhận) | bạn xác nhận ngay / tách AC04 sang ticket sau / seed 5 nhóm BR-CAT-30 | Bạn chốt danh sách ở G1; chưa chốt → tách AC04, ghi gap | Tách AC04 sang ticket sau; ghi gap.md chờ PO chốt danh sách | user G1, 2026-12-14 | no |
| Q8 | AC01 | US-801 AC6 thêm vế "không ẩn Sản phẩm khỏi danh sách chung" | giữ hành vi hiện có | Không đổi code hiển thị; BR-CAT-32.1 cùng ý | Giữ nguyên hành vi hiển thị | default: newer source wins (BR-CAT-32.1) | no |
| Q9 | AC01 | "Có Sản phẩm" tính trạng thái nào | mọi trạng thái | Đếm mọi `status` (`countProductsInCategory`) | Mọi trạng thái draft/active/archived | ticket AC01, BR-CAT-32 | no |

New glossary terms: none (`Danh mục lá` đã có trong GLOSSARY.md).
