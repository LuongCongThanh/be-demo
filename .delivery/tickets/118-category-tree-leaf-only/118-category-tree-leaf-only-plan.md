# 118-category-tree-leaf-only: Plan

Spec: [118-category-tree-leaf-only-spec.md](118-category-tree-leaf-only-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC05 | `category.service.ts`, `admin-category.service.ts`, `admin-product.service.ts`, `category-core.module.ts`, 2 controller, ADR 0033 | `category.service.spec.ts`, `admin-category.service.spec.ts`, `admin-product.service.spec.ts` | — (TC-CATLEAF-001..007, 010 ở cột unit) | — |
| S2 | AC03 | `scripts/category-leaf-audit.ts` | `scripts/category-leaf-audit.spec.ts`, TC-CATLEAF-008 | — | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/category/application/category.service.ts` | Thêm `lockLeafForAssignment(id)`: khoá cây, 404 khi không có, 400 khi có con; lá ẩn hợp lệ | message tiếng Anh | 400 / 404 |
| AC01 | `src/modules/catalog/category/category-core.module.ts`, `src/modules/catalog/category/category.module.ts`, `src/modules/catalog/category/storefront/storefront-category.module.ts` | Cung cấp + export `CategoryService` cho catalog | — | — |
| AC01 | `src/modules/catalog/product/application/admin-product.service.ts`, `src/modules/catalog/product/infrastructure/testing/product-test-services.ts` | create/update (khi có `categoryId`) chạy trong `TransactionRunner.run`, gọi `lockLeafForAssignment` trước khi ghi | — | 400 |
| AC01 | `src/modules/catalog/product/application/ports/product.repository.ts`, `src/modules/catalog/product/infrastructure/prisma-product.repository.ts` | Bỏ `categoryExists` (thay bằng kiểm tra lá) | — | — |
| AC01 | `src/modules/catalog/category/application/admin-category.service.ts` | create có `parentId` và update đổi `parentId`: lấy tree lock, cha đích còn Sản phẩm → 409 (Q1) | message tiếng Anh | 409 |
| AC01 | `src/modules/catalog/category/application/ports/category.repository.ts`, `src/modules/catalog/category/infrastructure/prisma-category.repository.ts` | Dùng lại `countChildCategories`, `countProductsInCategory`; không thêm port mới nếu đủ | — | — |
| AC02 | `src/modules/catalog/product/application/admin-product.service.ts`, `src/modules/catalog/category/application/admin-category.service.ts`, `docs/canonical/adr/0033-category-leaf-only-enforced-with-tree-lock.md` | Cùng `acquireCategoryTreeWriteLock` (Q4); thứ tự khoá: cây trước, ngôn ngữ sau | — | — |
| AC05 | `src/modules/catalog/product/admin/controllers/admin-product.controller.ts`, `src/modules/catalog/category/admin/controllers/admin-category.controller.ts`, `docs/openapi/openapi.json`, `category-leaf-contract.spec.ts`, `.prettierignore` | Swagger thêm 400 / 409; sinh lại snapshot; bỏ `.delivery/` khỏi Prettier (user duyệt 2026-12-14: snapshot nguồn phải giữ nguyên byte, tài liệu ticket có giới hạn dung lượng) | — | — |
| AC03 | `scripts/category-leaf-audit.ts` | Script tsx chỉ đọc (theo mẫu `scripts/*.ts` + spec): hàm thuần tìm Sản phẩm ở Danh mục có con; in id, slug, status, danh mục; chạy `npx tsx scripts/category-leaf-audit.ts` | — | rỗng = đạt, exit 0; có vi phạm → exit 1 |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| — | config không khai `sharedPaths` | — | — |

## 2. Tests per AC

Test design: `.delivery/118-category-tree-leaf-only/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `src/modules/catalog/category/application/category.service.spec.ts`: không tồn tại → 404; có con → 400; lá, lá ẩn dưới tổ tiên ẩn → ok<br>`src/modules/catalog/category/infrastructure/admin-category.service.spec.ts`: tạo/chuyển vào cha có Sản phẩm → 409; cha trống → ok<br>`src/modules/catalog/product/infrastructure/admin-product.service.spec.ts`: update không gửi `categoryId` → không kiểm lá<br>`test/admin/catalog/products.e2e-spec.ts`: TC-CATLEAF-001 POST vào cha → 400; TC-CATLEAF-002 POST vào lá ẩn (tổ tiên ẩn) → 201, giữ DRAFT; TC-CATLEAF-003 PATCH đổi sang cha → 400<br>`test/admin/catalog/categories.e2e-spec.ts`: TC-CATLEAF-004 con vào Danh mục có Sản phẩm ARCHIVED → 409; TC-CATLEAF-005 chuyển vào Danh mục có DRAFT → 409; TC-CATLEAF-006 có ACTIVE → 409 | — | — | — |
| AC02 | `src/modules/catalog/product/infrastructure/admin-product.service.spec.ts`: khoá cây trước khi kiểm lá và ghi<br>`test/system/category-leaf-race.e2e-spec.ts`: TC-CATLEAF-007 20 vòng gán Sản phẩm + thêm con song song vào cùng lá; TC-CATLEAF-009 20 vòng PATCH `categoryId` Sản phẩm + PATCH `parentId` Danh mục vào cùng lá; cả hai sau barrier, bên thua là 400/409 → không Sản phẩm nào ở Danh mục có con | — | — | — |
| AC03 | `scripts/category-leaf-audit.spec.ts`: Sản phẩm ở Danh mục có con → liệt kê; dữ liệu sạch → rỗng<br>`test/system/category-leaf-audit.e2e-spec.ts`: TC-CATLEAF-008 chạy trên DB test có vi phạm chèn thô → liệt kê đúng | — | — | — |
| AC05 | `src/modules/catalog/category/admin/controllers/category-leaf-contract.spec.ts` TC-CATLEAF-010 (đọc `docs/openapi/openapi.json`: 400/409 nêu quy tắc lá), cùng `swagger:check` đạt | — | — | — |

Test supertest trong `test/` (`commands.e2e`) là layer integration (`component`): capability `e2e` (Playwright) tắt nên cột E2E để trống.

## 3. Test data (capability `real-api`)

Không áp dụng (capability tắt).

## 4. Shared-environment writes (approved at G1)

Không có. Chạy script AC03 trên dữ liệu thật do người dùng làm (Q5).

## 5. External requests

Không có. AC04 tách khỏi ticket (spec Q7); câu hỏi cho PO ở `118-category-tree-leaf-only-gap.md`.

## 6. Test → evidence map

`.delivery/118-category-tree-leaf-only/evidence-map.json`: TC-CATLEAF-001..006 → AC01, 007, 009 → AC02, 008 → AC03, 010 → AC05.
