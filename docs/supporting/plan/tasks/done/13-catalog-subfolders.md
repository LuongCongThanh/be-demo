---
status: done
pr: #75
blocked-by: []
labels: [ready-for-agent]
---

# Spec 13: `catalog/` theo layout phẳng — `product/` `category/` `product-option/`

## Yêu cầu

Branch dự kiến: `refactor/catalog-subfolders` · Slice 0 của tái cấu trúc ba repo (spec cha nằm ở workspace, ngoài repo).

### Problem Statement

`modules/catalog/` vẫn chia theo vai trò file (`controllers/ services/ dto/ mappers/ domain/ constants/ decorators/`), trái với layout đã chốt ở `docs/canonical/architecture/02-modules.md` và `coding-style-conventions.md §2` (#73). Hai file hạ tầng còn sai chỗ: `bootstrap/setup-swagger.ts` và `common/utils/prisma-error.util.ts`.

### Solution

Thuần di chuyển + đổi tên file, không đổi hành vi:

- `catalog/product/`: `product.controller.ts` (← storefront `products.controller.ts`), `admin-product.controller.ts`, `product.service.ts`, `admin-product.service.ts`, `admin-product-image.service.ts`, `variant-response.mapper.ts`, `product.constants.ts` (gộp `product.constants.ts` + `variant-include.constant.ts`), `dto/` (← `dto/products/*`).
- `catalog/category/`: `category.controller.ts`, `admin-category.controller.ts`, `category.service.ts`, `admin-category.service.ts`, `category-tree.ts` (← `domain/`), `dto/` (← `dto/categories/*`).
- `catalog/product-option/`: `product-option.controller.ts`, `admin-product-option.controller.ts`, `product-option.service.ts`, `option-code.decorator.ts`, `dto/` (← `dto/product-options/*`).
- `bootstrap/setup-swagger.ts` (+ spec) → `bootstrap/openapi.ts`; `common/utils/prisma-error.util.ts` → `infrastructure/database/prisma-error.util.ts`.
- Tên class đổi theo tên file số ít khi file đổi tên (vd. `ProductsService` → `ProductService`); `catalog.module.ts` giữ ở gốc, `exports` không đổi.
- Xoá thư mục cũ rỗng. `catalog/pricing/` **không** thuộc task này (slice B).

### Acceptance criteria

- Route, Swagger và response không đổi: diff `jq -S` của Swagger trước/sau rỗng (như task 06).
- `typecheck`, `lint`, `build` pass. Test cũ chỉ được sửa đường dẫn import / tên class, không sửa assertion; không viết test mới.
- Không còn import tới đường dẫn cũ.

## Kết quả

### Report 13: `catalog/` theo layout phẳng (`report.md`)

Trạng thái: **done**, PR #75.

#### Bố cục hiện hành

PR #97 chủ ý supersede bố cục phẳng của ticket này: các entity `product/`, `category/`, `product-option/` và `pricing/` tiếp tục nằm trong Catalog, còn controller/service/DTO được nhóm theo audience/use case. Spec và kết quả PR #75 bên dưới ghi lại trạng thái khi ticket được hoàn thành; cấu trúc mới là quyết định tiếp nối, không phải thay đổi hồi tố acceptance criteria cũ.

#### Đã làm

- `catalog/` → `product/`, `category/`, `product-option/` (controller, service, dto, mapper, constants, decorator, spec theo tên số ít); `variant-include.constant.ts` gộp vào `product/product.constants.ts`.
- `bootstrap/setup-swagger(.spec).ts` → `bootstrap/openapi(.spec).ts`; `common/utils/prisma-error.util.ts` → `infrastructure/database/`.
- Class service đổi số ít (`ProductsService` → `ProductService`...); import và docs convention cập nhật; thư mục cũ đã xoá.

#### Kết quả

`typecheck`, `lint`, `build` xanh; unit 240/240; Swagger `jq -S` diff trước/sau rỗng; grep đường dẫn cũ ngoài task docs: 0 kết quả. E2E không chạy (không có DB local).

#### Quyết định lệch ticket

- Giữ nguyên tên class controller: operationId Swagger là `<Controller>_<method>` và `cms/.../Api.generated.ts` khoá theo operationId; đổi tên làm diff Swagger khác rỗng (đã thử, 32 dòng operationId đổi).
- Branch `chore/catalog-subfolders` thay vì `refactor/...` vì hook pre-push chưa cho `refactor/`.
