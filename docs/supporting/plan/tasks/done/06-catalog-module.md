---
status: done
pr: #63
blocked-by: []
---

# Spec 06: Gộp catalog thành một module

## Yêu cầu

Branch: `chore/catalog-module`

### Problem Statement

[01-system](../../../../canonical/architecture/01-system.md) (trước là `02-modules`) định nghĩa một module `catalog` sở hữu categories, products, sizes, colors, product_variants, product_images. Code đang tách thành 3 Nest module nông (`src/categories/`, `src/products/`, `src/product-options/`), mỗi cái tự import `AuthModule` và tự khai controller storefront + admin. Hiểu một Sản phẩm được bán thế nào phải nhảy qua 3 folder; `cart`/`pricing`/`inventory` sau này sẽ phải phụ thuộc 3 chỗ.

### Solution

Một `CatalogModule` duy nhất ở `src/modules/catalog/` — module đầu tiên dưới `src/modules/`. Bố cục theo 02-modules §4 và coding-style §2: gốc chỉ có `catalog.module.ts`; `controllers/{storefront,back-office}/`, `services/<entity>/`, `dto/<entity>/`, `domain/`, `mappers/`, `constants/`, `decorators/`. **Thuần di chuyển**: không đổi logic, route, Swagger tag, response.

### User Stories

1. As a developer working on catalog, I want every Danh mục / Sản phẩm / Biến thể / Size / Màu file in one module, so that I don't bounce between 3 folders to understand one rule.
2. As a developer starting `cart`/`pricing`/`inventory`, I want one `CatalogModule` to depend on, so that the dependency graph in 02-modules §3 matches the code.
3. As a reviewer, I want this PR to be a pure move with unchanged tests and API, so that I can approve it without re-reviewing business logic.
4. As a FE developer, I want routes and responses unchanged, so that nothing breaks on my side.

### Implementation Decisions

1. Một Nest module `CatalogModule`, thay 3 module cũ.
2. PR chỉ đụng catalog (+ docs liên quan); `auth`, `staff`, hạ tầng giữ nguyên chỗ.
3. Controller gom dưới `controllers/`: storefront → `controllers/storefront/`, `admin/*` → `controllers/back-office/` (bổ sung 2026-11-06 — cấp đầu module đồng đều `controllers/ services/ dto/` theo kiểu NestJS, vẫn giữ ranh giới phân quyền; áp dụng cho mọi module, xem `coding-style §2.2`); service và DTO chia theo thực thể (`categories/`, `products/`, `product-options/`) trong `services/`, `dto/`; gốc chỉ có `catalog.module.ts`. Đồng thời gom file rời trong `common/` vào `middleware/`, `logging/`, `utils/`.
4. Giữ nguyên cách chia service; không gộp/tách logic, không đổi tên file.
5. `CatalogModule` không `exports` gì — `CatalogReader` thiết kế khi làm `cart`/`pricing` (YAGNI).
6. Làm trước đề xuất #3; tạm vẫn `imports: [AuthModule]`.
7. Không tạo `events/` (catalog chưa phát event) và không tạo `catalog.service.ts` chung (giữ service hiện có).
8. Thứ tự path trong Swagger được phép đổi (`StaffModule` hiện nằm giữa Products và ProductOptions); nội dung phải giống hệt.

### Testing Decisions

- Không thêm/sửa test. Unit spec di chuyển cùng file nguồn; e2e ở `test/` giữ nguyên (chỉ gọi URL qua `AppModule`).
- Bằng chứng không đổi hành vi: số file test + số test trước = sau, Swagger JSON đã sắp xếp khoá trước = sau.

### Acceptance Criteria

- [x] AC1: `src/categories/`, `src/products/`, `src/product-options/` không còn tồn tại.
- [x] AC2: `app.module.ts` chỉ import `CatalogModule` cho phần catalog; `CatalogModule` không có `exports`.
- [x] AC3: `grep -rnE "#src/(categories|products|product-options)/" src test --include=*.ts` rỗng — không còn import/`vi.mock` tới đường dẫn cũ (grep ban đầu không có `#src/` khớp cả URL `/api/v1/admin/products/...` trong e2e nên không dùng được làm tiêu chí).
- [x] AC4: `npm run lint`, `typecheck`, `test`, `test:e2e` xanh **không sửa assertion nào**; số file test và số test bằng trước.
- [x] AC5: `jq -S . swagger-before.json` và `jq -S . swagger-after.json` (từ `/docs-json`) diff rỗng.
- [x] AC6: 02-modules §4 mục "Hiện tại" cập nhật cả câu mô tả lẫn cây (có `modules/catalog/`, bỏ `categories/ products/`).
- [x] AC7: Controller nằm dưới `modules/catalog/controllers/{storefront,back-office}/`; `coding-style §2.2/§2.6` và `02-modules §4` cập nhật theo.

### Out of scope

Gộp identity (#2), decorator `@Authorize` (#3), `infrastructure/` (#4), tách service theo use case, đổi tên `product-options` theo GLOSSARY, `CatalogReader`.

## Kế hoạch

### Guide 06: Gộp catalog thành một module (`guide.md`)

#### Layout đích

```text
src/modules/catalog/
├── catalog.module.ts                 # file duy nhất ở gốc
├── controllers/
│   ├── storefront/                   # categories, products, product-options
│   └── back-office/                  # admin-categories, admin-products, admin-product-options
├── services/{categories,products,product-options}/
├── dto/{categories,products,product-options}/
├── domain/  mappers/  constants/  decorators/
```

Vì sao `controllers/` chứa 2 thư mục con: cấp đầu module đồng đều `controllers/ services/ dto/` kiểu NestJS, nhưng vẫn nhìn thư mục là biết route nào là `/admin/*` (cần guard Staff). Áp dụng cho mọi module — `coding-style §2.2`.

#### Cách di chuyển an toàn

1. Chụp "trước": `find src -name '*.spec.ts' | wc -l`, `npm test`, `npm run test:e2e`, Swagger `curl localhost:$PORT/docs-json` (app chạy với `SWAGGER_ENABLED=true`).
2. Chỉ dùng `git mv` (giữ lịch sử, `git diff -M` hiện `R`).
3. Sửa import bằng sed trên chuỗi `#src/...` — **gồm cả chuỗi trong `vi.mock(...)`**, typecheck không bắt.
4. Grep đường dẫn cũ phải rỗng: `grep -rnE "catalog/(storefront|back-office)/" src test`.
5. `lint`, `typecheck`, `test`, `test:e2e` — không sửa assertion; số test bằng trước.
6. `diff <(jq -S . before.json) <(jq -S . after.json)` rỗng.

#### Bẫy

- Không tạo barrel `index.ts` (ESM/DI load-order, coding-style §3).
- Thứ tự controller trong `catalog.module.ts` giữ nguyên để thứ tự route không đổi.

### Plan 06: Gộp catalog thành một module (`plan.md`)

Branch: `chore/catalog-module` (từ `dev`). Một PR, commit `refactor: merge catalog folders into a single CatalogModule`.

Hướng dẫn thực hiện: [guide.md](./06-catalog-module.md#kế-hoạch). Kết quả: [report.md](./06-catalog-module.md#kết-quả).

#### Bảng di chuyển file (54 file, đã đối chiếu `find`)

Mọi `x.spec.ts` đi cùng `x.ts` (kể cả dto spec → `dto/`).

| Hiện tại                                                                                                      | Đích (`src/modules/catalog/…`)                                |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `categories/categories.module.ts`, `products/products.module.ts`, `product-options/product-options.module.ts` | **xoá** → `catalog.module.ts` (mới)                           |
| `categories/categories.controller.ts`                                                                         | `controllers/storefront/categories.controller.ts`             |
| `products/products.controller.ts`                                                                             | `controllers/storefront/products.controller.ts`               |
| `product-options/product-options.controller.ts`                                                               | `controllers/storefront/product-options.controller.ts`        |
| `categories/admin-categories.controller.ts`                                                                   | `controllers/back-office/admin-categories.controller.ts`      |
| `products/admin-products.controller.ts`                                                                       | `controllers/back-office/admin-products.controller.ts`        |
| `product-options/admin-product-options.controller.ts`                                                         | `controllers/back-office/admin-product-options.controller.ts` |
| `categories/{categories,admin-categories}.service.ts`, `category-tree.ts`                                     | gốc module                                                    |
| `products/{products,admin-products,admin-product-images}.service.ts`, `variant-response.mapper.ts`            | gốc module                                                    |
| `products/admin-products-lifecycle.service.spec.ts` (test cho `admin-products.service.ts`)                    | gốc module                                                    |
| `product-options/product-options.service.ts`                                                                  | gốc module                                                    |
| `categories/dto/*`, `products/dto/*`, `product-options/dto/*` (gồm `option-code.decorator.ts`)                | `dto/*` — không trùng tên file                                |

`catalog.module.ts` (giữ thứ tự controller như trong từng module cũ):

```ts
@Module({
  imports: [AuthModule],
  controllers: [
    CategoriesController,
    AdminCategoriesController,
    ProductsController,
    AdminProductsController,
    ProductOptionsController,
    AdminProductOptionsController,
  ],
  providers: [CategoriesService, AdminCategoriesService, ProductsService, AdminProductsService, AdminProductImagesService, ProductOptionsService],
})
export class CatalogModule {}
```

`app.module.ts`: bỏ `CategoriesModule` (dòng 9), `ProductsModule` (13), `ProductOptionsModule` (15); đặt `CatalogModule` tại vị trí `CategoriesModule` cũ.

#### Các bước

1. [x] Trên `dev`, ghi metric "trước" vào [metric.md](./06-catalog-module.md#kết-quả): số file test (`find src -name '*.spec.ts' | wc -l`), số test (output `npm test`). Lưu Swagger: chạy app với env dev + `SWAGGER_ENABLED=true` (`docker compose up -d` cho DB), `curl localhost:$PORT/docs-json > <scratchpad>/swagger-before.json`.
2. [x] `git mv` theo bảng trên (giữ lịch sử).
3. [x] Viết lại import: thay `#src/categories/`, `#src/products/`, `#src/product-options/` → `#src/modules/catalog/` + `controllers/storefront/` / `controllers/back-office/` / `services/` / `dto/` đúng chỗ. Gồm cả chuỗi trong `vi.mock(...)` (typecheck không bắt).
4. [x] Tạo `catalog.module.ts`; sửa `app.module.ts` như trên.
5. [x] Chạy AC3 grep; `lint`, `typecheck`, `test`, `test:e2e` — không sửa assertion; so số file test/số test với metric "trước".
6. [x] Swagger "sau" → `diff <(jq -S . before) <(jq -S . after)` rỗng.
7. [x] Docs: 02-modules §4 "Hiện tại" — sửa câu "module để phẳng dưới `src/`…", thêm `modules/catalog/`, bỏ dòng `categories/ products/`.
       7b. [x] Gom `storefront/` + `back-office/` vào `controllers/` (`git mv`, sửa import `#src/modules/catalog/controllers/...`); sửa `coding-style §2.2/§2.6`, `02-modules §4`; verify lại lint/typecheck/test/e2e + Swagger diff. Tạo task 07 cho `auth`/`staff`.
8. [ ] Ghi metric "sau"; `/code-review`; `/ship`.
9. [ ] Sau merge: `report.md`, `status: done`, `pr: #NN` trong spec + bảng tổng.

#### Rủi ro

- **Thứ tự route**: gộp module đổi thứ tự đăng ký so với `StaffModule`. Chỉ nguy hiểm nếu route tĩnh/động đè nhau — e2e + Swagger diff (đã sắp xếp) bắt được thay đổi nội dung.
- **`vi.mock` path sai** chỉ lỗi lúc chạy test → bước 3 + AC3 grep.
- **ESM/DI load-order** (coding-style §3): không barrel, import `#src/...` tới file thật.

## Kết quả

### Report 06: Gộp catalog thành một module (`report.md`)

Trạng thái: **done**, merged PR #63.

#### Đã làm

- 3 module `categories/`, `products/`, `product-options/` → 1 `CatalogModule` ở `src/modules/catalog/` (`ad5cc32`).
- Controller gom dưới `controllers/{storefront,back-office}/`; convention `coding-style §2.2/§2.6` + `02-modules §4` cập nhật cho mọi module.
- Task follow-up: [07-identity-module](07-identity-module.md) cho `auth`/`staff`.

#### Kết quả

AC1–AC7 đạt. Unit 233/233, e2e 175 (+1 skip sẵn có), Swagger `jq -S` diff rỗng (41 path). Chi tiết: [metric.md](./06-catalog-module.md#kết-quả).

#### Quyết định lệch kế hoạch

- Tách 2 hằng số ra `constants/` (không đổi giá trị): `SKU_PATTERN` (từ `create-variant.dto.ts` → `constants/product.constants.ts`) và `VARIANT_INCLUDE` (từ `variant-response.mapper.ts` → `constants/variant-include.constant.ts`) để khớp thư mục vai trò `constants/`. Lệch nhẹ khỏi "thuần di chuyển"; test + Swagger chứng minh không đổi hành vi.

- Plan ban đầu để controller ở `storefront/`, `back-office/` ngay gốc module; đổi sang `controllers/` sau review (2026-11-06) để cấp đầu module đồng đều kiểu NestJS. Không cần ADR (di chuyển file, dễ đảo ngược).

### Metric 06: Gộp catalog thành một module (`metric.md`)

Đo ngày 2026-11-06. "Trước" = `ed45eec` (dev), "Sau" = `451ed2d` (`chore/catalog-module`).

#### Hành vi (bằng chứng pure move)

| Chỉ số                                | Trước            | Sau                           |
| ------------------------------------- | ---------------- | ----------------------------- |
| Folder catalog dưới `src/`            | 3                | 1 (`modules/catalog/`)        |
| Nest module catalog                   | 3                | 1                             |
| `imports: [AuthModule]` trong catalog | 3                | 1                             |
| Số file `*.spec.ts` trong `src/`      | 30               | 30                            |
| Unit test pass                        | 233              | 233                           |
| E2E test pass                         | 175 (+1 skipped) | 175 (+1 skipped)              |
| Swagger path                          | 41               | 41                            |
| Swagger diff (`jq -S`)                | —                | **rỗng** (70 699 byte cả hai) |
| AC3 grep đường dẫn cũ                 | —                | 0 kết quả                     |
| `lint` / `typecheck`                  | —                | xanh                          |

#### Code

| Chỉ số                                  | Giá trị                            |
| --------------------------------------- | ---------------------------------- |
| File `src/` + `test/` đổi               | 72 (+153 / −155 dòng)              |
| Trong đó rename (`git diff -M`)         | 60 R · 6 M · 3 A · 3 D             |
| File `.ts` trong `modules/catalog/`     | 57                                 |
| Dòng code non-spec / spec trong catalog | 1 798 / 1 166                      |
| Logic / assertion bị sửa                | 0                                  |
| Tỉ lệ code chạy tốt (test pass)         | 408/408 (100 %), 1 e2e skip sẵn có |

#### Bước 2: gom controller vào `controllers/`

| Chỉ số                    | Giá trị                                   |
| ------------------------- | ----------------------------------------- |
| File controller di chuyển | 6 (`git mv`, 0 dòng logic)                |
| File sửa import           | `catalog.module.ts` + spec liên quan      |
| Docs convention sửa       | `coding-style §2.2/§2.6`, `02-modules §4` |
| Unit / e2e                | 233/233 · 175 (+1 skip)                   |
| Swagger diff `jq -S`      | rỗng                                      |
| ADR sửa                   | 0 (không ADR nào mô tả layout)            |

#### Token (Claude Code, ước lượng)

Agent không đọc được bộ đếm token thật; số dưới là ước lượng từ lượng context đã nạp. Số chính xác: xem `/cost` hoặc usage dashboard.

| Phiên                             | Ước lượng               |
| --------------------------------- | ----------------------- |
| Di chuyển file (commit `ad5cc32`) | không đo (phiên trước)  |
| Verify AC + Swagger diff + metric | ~35k input / ~3k output |
| Grill + gom `controllers/` + docs | ~30k input / ~8k output |
