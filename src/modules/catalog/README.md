# Catalog module

Tài liệu này mô tả cây thư mục và trách nhiệm chính của từng thành phần trong module `catalog`.

## Sơ đồ tổng quan

```text
catalog/
├── category/        CategoryModule: Danh mục, cây, locale, ảnh và bản dịch (kiến trúc chung, ADR 0015)
│   ├── category.module.ts, category-core.module.ts
│   ├── models/        model, tree/, image/
│   ├── services/      service và contracts/
│   ├── data/          prisma/, translation/
│   ├── testing/
│   ├── admin/         controllers/, dto/, mappers/, admin-category.module.ts
│   └── storefront/    controllers/, dto/, mappers/, storefront-category.module.ts
├── product/         Sản phẩm, biến thể, ảnh và truy vấn storefront (models/ services/ data/ api/ admin/ storefront/ testing/)
├── product-option/  Kích cỡ và màu sắc dùng cho biến thể
├── size-chart/      Bảng số đo theo Loại trang phục × Giới tính
├── fabric/          Danh mục Vải (BR-CAT-24)
├── style-option/    Kiểu ve, Kiểu cổ (BR-CAT-25.3)
├── pricing/         Giá khuyến mãi của biến thể
├── services/        CatalogService (công khai) và contracts/ (port) của nó; models/, data/ của nó
└── catalog.module.ts Composition root; import CategoryModule, InventoryModule; export CatalogService
```

Với Category: Controller → service (`services/`) → Port (abstract class, `services/contracts/`) → adapter (`data/`); Controller chuyển kết quả thành DTO qua mapper của bề mặt (`admin/mappers`, `storefront/mappers`). Các feature khác cùng bộ khung đó.

## Thư mục và file

### Module gốc

- [`catalog.module.ts`](./catalog.module.ts) — composition root cho product, product-option và pricing; import `CategoryModule` và `InventoryModule`; export `CatalogService`.

### `category/`

`CategoryModule` là composition root riêng theo [module-architecture-conventions.md](../../../docs/canonical/conventions/module-architecture-conventions.md) (Category tách Core/Admin/Storefront Nest module); `CatalogModule` chỉ import module này. Không có dependency từ Domain/Application tới Prisma, HTTP DTO, Cloudinary hoặc provider translation.

#### Domain

- [`category.module.ts`](./category/category.module.ts) — import `AdminCategoryModule` và `StorefrontCategoryModule`; [`category-core.module.ts`](./category/category-core.module.ts) bind port sang adapter (`useExisting`).
- [`category.model.ts`](./category/models/category.model.ts) — domain model cho danh mục, bản dịch và locale.
- [`category-tree.ts`](./category/models/tree/category-tree.ts) — dựng cây hiển thị và kiểm tra visibility thuần, không phụ thuộc DTO/Prisma.
- `models/category-locale.ts`, `models/image/`, `models/category-errors.ts` — locale, quy tắc ảnh và lỗi slug trùng (`CategorySlugConflictError extends ConflictError`).

#### Application

- `services/contracts/` — `CategoryRepository`, `CategoryLanguageRepository`, `CategoryTranslationRepository`, `CategoryTranslationJobRepository` (hàng đợi worker dịch) và `CategoryTranslator`, đều là abstract class. Ảnh dùng port `ImageStorage` dùng chung.
- `services/*.service.ts` — `AdminCategoryService`, `AdminCategoryImageService`, `AdminCategoryTranslationService`, `CategoryLanguageService`, `CategoryTranslationService` (worker) và `CategoryService` (storefront). Giao dịch mở bằng `TransactionRunner`; lỗi là lỗi nghiệp vụ dùng chung.

#### HTTP

- `admin/controllers/`, `storefront/controllers/` là HTTP adapter; `admin/dto/` chia theo category, image và localization; `storefront/dto/` giữ hợp đồng response/query.
- [`admin category-response.mapper.ts`](./category/admin/mappers/category-response.mapper.ts) và
  [`storefront category-response.mapper.ts`](./category/storefront/mappers/category-response.mapper.ts)
  chuyển Domain result thành response DTO.

#### Infrastructure và Testing

- `data/prisma/prisma-*.repository.ts` hiện thực các persistence port qua `txHost.tx`; `category-prisma-selects.ts` chứa include dùng chung và kiểm tra giao dịch đang mở.
- [`category-translation.client.ts`](./category/data/translation/category-translation.client.ts) hiện thực `CategoryTranslator`.
- [`category-test-providers.ts`](./category/testing/category-test-providers.ts) là helper unit test (adapter thật trên Prisma giả). Spec chạy service qua adapter Prisma đặt trong `services/` cạnh service; các spec khác đặt cạnh thành phần được kiểm thử.

### `services/`, `models/`, `data/` (gốc module)

- [`catalog.service.ts`](./services/catalog.service.ts) — `CatalogService`, provider duy nhất `CatalogModule` export: `getPurchasableVariants(variantIds, { lockForUpdate?, at? })` cho cart/checkout; `getVariantSummaries(variantIds, { at? })` cho cart (kể cả Biến thể đã ngừng bán).
- [`purchasable-variant.repository.ts`](./services/contracts/purchasable-variant.repository.ts), [`purchasable-variant.model.ts`](./models/purchasable-variant.model.ts), [`prisma-purchasable-variant.repository.ts`](./data/prisma-purchasable-variant.repository.ts) — port, model và adapter của hàm trên.

### `product/`

Sản phẩm, biến thể và ảnh.

- `models/` — [`product.model.ts`](./product/models/product.model.ts) (model và const `ProductStatus`/`VariantStatus`/`Gender`), [`product-offering.rules.ts`](./product/models/product-offering.rules.ts) (BR-CAT-20/26/29: điều kiện đăng bán gồm Hàng có sẵn của Bộ vest, số ảnh tối thiểu), [`suit.rules.ts`](./product/models/suit.rules.ts) (BR-CAT-26: liên kết món, giá tổng) và [`product-offering-input.rules.ts`](./product/models/product-offering-input.rules.ts) (input Phương thức bán → cột), [`product-search.ts`](./product/models/product-search.ts) (bộ lọc storefront, còn hàng của mục danh sách), hằng số SKU và ảnh.
- `services/` — `ProductService` (chi tiết storefront), `StorefrontProductListService` (danh sách storefront), `AdminProductService`, `AdminProductVariantService` (tạo Biến thể kèm dòng tồn kho qua `InventoryService`, Giá bán qua `PricingService`), `AdminProductImageService`, `AdminSuitService` (món của Bộ vest, kiểm Bộ vest khi món đổi), `StorefrontSuitService` (món trong chi tiết công khai); `contracts/` có `ProductRepository`, `ProductStorefrontRepository`, `ProductImageRepository`, `SuitComponentRepository`.
- `data/` — adapter Prisma của ba port, [`product-search.query.ts`](./product/data/product-search.query.ts) (raw SQL lọc/sắp theo giá danh sách: Giá áp dụng, không có thì Giá từ) và [`ready-to-wear-prices.query.ts`](./product/data/ready-to-wear-prices.query.ts) (giá Hàng có sẵn, gồm Bộ vest), `product-prisma.ts` (include chung, kiểm enum). `testing/` chứa helper unit test.
- `api/` — DTO (`api/dto/`) và mapper (`api/mappers/`) dùng chung hai bề mặt, gồm [`product-offering-response.dto.ts`](./product/api/dto/product-offering-response.dto.ts) và [`product-offering.mapper.ts`](./product/api/mappers/product-offering.mapper.ts) (khối `readyToWear`/`bespoke`), [`presigned-image-upload-response.dto.ts`](./product/api/dto/presigned-image-upload-response.dto.ts) mà Category cũng dùng.
- `admin/` và `storefront/` — `controllers/` và `dto/` (Admin có [`offering-input.dto.ts`](./product/admin/dto/offering-input.dto.ts)); `storefront/mappers/` map mục danh sách.
- Kiểm tra vận hành: `npm run audit:product-images` (`scripts/product-image-audit.ts`) liệt kê Sản phẩm `active`/`archived` dưới 3 ảnh.

### `product-option/`

Kích cỡ và màu sắc dùng chung cho Biến thể.

- `models/product-option.model.ts`, `services/product-option.service.ts` (cũng là service công khai cho product: `findSize`, `findColor`), `services/contracts/product-option.repository.ts`, `data/prisma-product-option.repository.ts`.
- `api/dto/` — `SizeResponseDto`, `ColorResponseDto`, `SizeSummaryDto`/`ColorSummaryDto`.
- `admin/` (`controllers/`, `dto/`, `decorators/` với decorator `OptionCode`) và `storefront/controllers/`.

### `size-chart/`

Bảng số đo (BR-CAT-23): mỗi cặp Loại trang phục × Giới tính (Nam, Nữ, không có Bộ vest), hàng là size, cột cố định theo Loại trang phục.

- `models/` — [`size-chart.model.ts`](./size-chart/models/size-chart.model.ts) (const `BodyMeasurement`, cột theo Loại trang phục) và [`size-chart.rules.ts`](./size-chart/models/size-chart.rules.ts) (kiểm cặp, đủ cột, cm dương bội 0,5; lưu mm).
- `services/` — `SizeChartService` (đọc size qua `ProductOptionService`, Sản phẩm qua `ProductService`), `contracts/size-chart.repository.ts`; `data/prisma-size-chart.repository.ts`.
- `api/dto/` response; `admin/` (`controllers/`, `dto/`) sửa từng dòng size; `storefront/controllers/` cho `GET /products/:id/size-chart`.

### `pricing/`

Giá khuyến mãi của Biến thể.

- `models/` — [`sale-price.model.ts`](./pricing/models/sale-price.model.ts) và [`sale-price-status.ts`](./pricing/models/sale-price-status.ts).
- `services/` — `AdminSalePriceService`, [`pricing.service.ts`](./pricing/services/pricing.service.ts) (`PricingService` công khai trong `catalog`), `contracts/sale-price.repository.ts`.
- `data/` — `prisma-sale-price.repository.ts` và [`active-sale-prices.ts`](./pricing/data/active-sale-prices.ts) (cart còn gọi thẳng đến task 45).
- `admin/` — `controllers/` và `dto/`.

### `fabric/`

Danh mục Vải: `models/` (enum, `fabric.rules.ts` kiểm cấp Super và g/m), `FabricService` (đọc màu qua `ProductOptionService`; ẩn Vải hỏi `ProductService.assertFabricHideAllowed` trong cùng transaction), `FabricImageService`; `admin/` CRUD và ảnh, `storefront/controllers/` cho `GET /fabrics`.

### `style-option/`

Kiểu ve và Kiểu cổ chung bảng `style_options` theo `kind`. `admin/controllers/admin-style-option.controller.ts` sinh hai controller (`/admin/lapel-styles`, `/admin/collar-styles`) từ một factory.

### Vải của Sản phẩm

Danh sách Vải của Sản phẩm nằm ở `product/` (`AdminProductFabricService`, `PUT /admin/products/:id/fabrics`), để product không phụ thuộc `fabric/`; tuỳ chọn May đo theo Loại trang phục ở `product/models/bespoke-options.ts`.

## Ghi chú cấu trúc

- Category tách port (`category/services/contracts/`) và adapter theo công nghệ (`category/data/prisma/`, `category/data/translation/`).
- Mọi feature (category, product, product-option, size-chart, fabric, style-option, pricing) theo kiến trúc chung: chỉ `data/` dùng Prisma; feature gọi nhau qua `models/`, `api/` và service công khai `services/<feature>.service.ts`.
- Các file `*.spec.ts` là kiểm thử cho domain, DTO, client hoặc service tương ứng; `category-test-providers.ts` là helper phục vụ test.
