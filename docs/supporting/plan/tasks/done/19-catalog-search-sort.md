---
status: done
pr: #86
blocked-by: []
labels: [ready-for-agent]
---

# Spec 19: Tìm kiếm, sắp xếp và lọc giá danh sách Sản phẩm

## Yêu cầu

Branch: `feature/catalog-search-sort` · Slice B1 (Catalog) của tái cấu trúc ba repo. Không viết test mới (Phase 7); xác minh bằng typecheck, lint, build, Swagger và chạy tay. Test cũ chỉ sửa cơ chế, test của hành vi đã bỏ thì xoá và ghi lại cho Phase 7.

### Problem Statement

Storefront cần trang danh sách, danh mục và tìm kiếm đọc từ API. `GET /products` chỉ lọc theo danh mục, size, màu và luôn trả mới nhất trước: không tìm theo tên (BR-CAT-13), không sắp theo giá, không lọc giá, và mỗi dòng không có giá nên thẻ sản phẩm không hiện được giá. CMS cần ô tìm kiếm ở danh sách Sản phẩm.

### Solution

- `GET /products` thêm:
  - `q`: chuỗi con của tên, không phân biệt hoa thường và dấu tiếng Việt (extension `unaccent`), bỏ khoảng trắng đầu/cuối, rỗng là không lọc; `%` và `_` là ký tự thường.
  - `minPrice`, `maxPrice`: lọc theo giá thấp nhất của các Biến thể ACTIVE.
  - `sort`: `newest` (mặc định), `price_asc`, `price_desc`; sắp theo giá thấp nhất của các Biến thể ACTIVE. `bestseller` (BR-CAT-12) để slice C vì cần Đơn hàng.
  - Mỗi dòng thêm `minPrice`, `maxPrice` (VND số nguyên). Response đổi sang `PaginatedProductListResponseDto`.
  - Sản phẩm ACTIVE không còn Biến thể ACTIVE nào không hiện trong danh sách (không có gì để mua).
- `GET /admin/products`: query DTO tách khỏi DTO storefront; thêm `q` tìm theo tên hoặc SKU (không phân biệt hoa thường). Bỏ `size`, `color` vốn bị bỏ qua.
- Khi B2 thêm Giá khuyến mãi, "giá" trong lọc và sắp đổi thành giá áp dụng.
- Sinh lại `docs/openapi/openapi.json`; tag `openapi-v0.3.0` phát hành sau PR upload ảnh.

### Acceptance criteria

- Chạy tay: `q=ao thun` và `q=ÁO TH` đều tìm thấy "Áo Thun Cotton Đen"; `q=den` và `q=đen` cũng vậy; `q=_` chỉ khớp tên có `_`; `q` toàn khoảng trắng trả đủ danh sách.
- `sort=price_asc` / `price_desc` đúng thứ tự, phân trang ổn định; `sort=bestseller` → 400.
- `minPrice`/`maxPrice` lọc đúng; `size=M` vẫn lọc như cũ.
- Admin `q=tshirt` tìm theo SKU, `q=cotton` theo tên; `size=M` ở admin → 400.

## Kết quả

### Report 19 (`report.md`)

- **PR:** #86
- **Ngày merge:**

#### Đã làm

- Migration `20261113120000_unaccent_search`: `CREATE EXTENSION IF NOT EXISTS unaccent`.
- `product-search.query.ts`: SQL lọc, tìm kiếm, sắp xếp, phân trang cho storefront (Prisma không sắp theo `MIN()` của quan hệ và không gọi được `unaccent`). `ProductService.findAll` lấy id + khoảng giá theo trang rồi đọc Sản phẩm bằng Prisma, giữ thứ tự của SQL. Tham số đều đi qua `Prisma.sql` (không nối chuỗi).
- `ListProductsQueryDto` thêm `q`, `minPrice`, `maxPrice`, `sort`; DTO mới `ProductListItemResponseDto` (`minPrice`, `maxPrice`) và `PaginatedProductListResponseDto`.
- `AdminListProductsQueryDto` kế thừa `PaginationDto` thay vì DTO storefront; thêm `q` (tên hoặc SKU, `contains` + `insensitive`).
- `docs/openapi/openapi.json` sinh lại.

#### Lệch so với spec và rủi ro còn lại

- Tìm kiếm ở admin không bỏ dấu (Prisma `contains`); storefront mới bỏ dấu. Đủ cho back-office vì có thể tìm theo SKU.
- Chưa có index cho tìm kiếm (`unaccent` không IMMUTABLE nên không index trực tiếp được); quét bảng chấp nhận được với quy mô MVP.
- Danh mục chỉ lọc đúng `categoryId`, chưa gồm danh mục con (giữ nguyên hành vi cũ).

#### Test cũ đã chạm

| File                                                  | Thay đổi                                                                                                                                                 |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/catalog/product/product.service.spec.ts` | Xoá 2 test kiểm hình dạng `where` của Prisma trong `findAll` (hành vi đã thay bằng SQL). Phase 7 viết lại bằng test tích hợp trên DB thật cho `findAll`. |

| `test/products.e2e-spec.ts` | Test "only ACTIVE products appear": thêm một Biến thể cho Sản phẩm ACTIVE trước khi đọc danh sách, vì danh sách giờ bỏ Sản phẩm không còn Biến thể ACTIVE. Assertion giữ nguyên. |

Không có test mới.

#### Kiểm tra

- `npm run typecheck`, `npm run lint` (chỉ còn warning cũ `no-explicit-any`), `npm run test` (238 pass), `npm run build`, `npm run openapi:write`, `npm run test:e2e` (175 pass) pass.

#### Acceptance criteria: chạy tay trên API local

Postgres 17 + Redis 8 docker throwaway (`b1-pg` :55439, `b1-redis` :56389), `prisma migrate deploy` + `prisma/seed.ts`, API `node dist/main.js` cổng 8080. Đổi tên hai Sản phẩm seed bằng SQL để có tên tiếng Việt: "Áo Thun Cotton Đen", "Quần 100%_Linen".

```
-- all (newest)      total 10 | Canvas Tote Bag 150000 ; Leather Belt 290000 ; … ; Classic Cotton T-Shirt 199000
-- price_asc limit 5 total 10 | Canvas Tote Bag 150000 ; Classic Cotton T-Shirt 199000 ; Leather Belt 290000 ; Oversized Polo Shirt 320000 ; Linen Short Sleeve Shirt 390000
-- price_desc        total 10 | Leather Loafers 1200000 ; Running Sneakers 890000 ; Straight Leg Jeans 550000
-- q blank           total 10
-- minPrice=200000&maxPrice=300000  total 1 | Leather Belt 290000
-- size=M            total 4
-- sort=bestseller   400 "sort must be one of the following values: newest, price_asc, price_desc"
-- limit=2&page=2    Leather Loafers ; Running Sneakers
q=shirt       → 3 Linen Short Sleeve Shirt ; Oversized Polo Shirt ; Slim Fit Dress Shirt
q=ao thun     → 1 Áo Thun Cotton Đen
q=ÁO TH       → 1 Áo Thun Cotton Đen
q=den         → 1 Áo Thun Cotton Đen
q=đen         → 1 Áo Thun Cotton Đen
q=100%_       → 1 Quần 100%_Linen
q=100%x       → 0
q=_           → 1 Quần 100%_Linen
admin q=cotton → 1 Áo Thun Cotton Đen
admin q=tshirt → 1 Áo Thun Cotton Đen   (theo SKU)
admin q=SNEAK  → 1 Running Sneakers
admin size=M   → 400 "property size should not exist"
```
