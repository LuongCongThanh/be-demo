# Catalog module

Tài liệu này mô tả cây thư mục và trách nhiệm chính của từng thành phần trong module `catalog`.

## Sơ đồ tổng quan

```text
catalog/
├── category/        CategoryModule: Danh mục, cây, locale, ảnh và bản dịch (kiến trúc chung, ADR 0015)
│   ├── category.module.ts, category-core.module.ts
│   ├── domain/
│   ├── application/   service và ports/
│   ├── infrastructure/
│   ├── admin/         controllers/, dto/, mappers/, admin-category.module.ts
│   └── storefront/    controllers/, dto/, mappers/, storefront-category.module.ts
├── product/         Sản phẩm, biến thể, ảnh và truy vấn storefront (domain/ application/ infrastructure/ presentation/ admin/ storefront/)
├── product-option/  Kích cỡ và màu sắc dùng cho biến thể
├── pricing/         Giá khuyến mãi của biến thể
├── application/     CatalogService (công khai) và port của nó
└── catalog.module.ts Composition root; import CategoryModule, InventoryModule; export CatalogService
```

Với Category: Controller → Application Service → Port (abstract class) → Infrastructure Adapter; Controller chuyển kết quả thành DTO qua mapper của bề mặt (`admin/mappers`, `storefront/mappers`). Các feature khác cùng bộ khung đó.

## Thư mục và file

### Module gốc

- [`catalog.module.ts`](./catalog.module.ts) — composition root cho product, product-option và pricing; import `CategoryModule` và `InventoryModule`; export `CatalogService`.

### `category/`

`CategoryModule` là composition root riêng theo [module-architecture-conventions.md](../../../docs/canonical/conventions/module-architecture-conventions.md) (Category tách Core/Admin/Storefront Nest module); `CatalogModule` chỉ import module này. Không có dependency từ Domain/Application tới Prisma, HTTP DTO, Cloudinary hoặc provider translation.

#### Domain

- [`category.module.ts`](./category/category.module.ts) — import `AdminCategoryModule` và `StorefrontCategoryModule`; [`category-core.module.ts`](./category/category-core.module.ts) bind port sang adapter (`useExisting`).
- [`category.model.ts`](./category/domain/models/category.model.ts) — domain model cho danh mục, bản dịch và locale.
- [`category-tree.ts`](./category/domain/tree/category-tree.ts) — dựng cây hiển thị và kiểm tra visibility thuần, không phụ thuộc DTO/Prisma.
- `domain/localization/`, `domain/image/`, `domain/errors/` — locale, quy tắc ảnh và lỗi slug trùng (`CategorySlugConflictError extends ConflictError`).

#### Application

- `application/ports/` — `CategoryRepository`, `CategoryLanguageRepository`, `CategoryTranslationRepository`, `CategoryTranslationJobRepository` (hàng đợi worker dịch) và `CategoryTranslator`, đều là abstract class. Ảnh dùng port `ImageStorage` dùng chung.
- `application/*.service.ts` — `AdminCategoryService`, `AdminCategoryImageService`, `AdminCategoryTranslationService`, `CategoryLanguageService`, `CategoryTranslationService` (worker) và `CategoryService` (storefront). Giao dịch mở bằng `TransactionRunner`; lỗi là lỗi nghiệp vụ dùng chung.

#### HTTP

- `admin/controllers/`, `storefront/controllers/` là HTTP adapter; `admin/dto/` chia theo category, image và localization; `storefront/dto/` giữ hợp đồng response/query.
- [`admin category-response.mapper.ts`](./category/admin/mappers/category-response.mapper.ts) và
  [`storefront category-response.mapper.ts`](./category/storefront/mappers/category-response.mapper.ts)
  chuyển Domain result thành response DTO.

#### Infrastructure và Testing

- `infrastructure/prisma-*.repository.ts` hiện thực các persistence port qua `txHost.tx`; `category-prisma-selects.ts` chứa include dùng chung và kiểm tra giao dịch đang mở.
- [`category-translation.client.ts`](./category/infrastructure/category-translation.client.ts) hiện thực `CategoryTranslator`.
- [`category-test-providers.ts`](./category/infrastructure/testing/category-test-providers.ts) là helper unit test (adapter thật trên Prisma giả). Spec chạy service qua adapter Prisma đặt trong `infrastructure/`; các spec khác đặt cạnh thành phần được kiểm thử.

### `application/`, `domain/`, `infrastructure/` (gốc module)

- [`catalog.service.ts`](./application/catalog.service.ts) — `CatalogService`, provider duy nhất `CatalogModule` export: `getPurchasableVariants(variantIds, { lockForUpdate?, at? })` cho cart/checkout; `getVariantSummaries(variantIds, { at? })` cho cart (kể cả Biến thể đã ngừng bán).
- [`purchasable-variant.repository.ts`](./application/ports/purchasable-variant.repository.ts), [`purchasable-variant.model.ts`](./domain/purchasable-variant.model.ts), [`prisma-purchasable-variant.repository.ts`](./infrastructure/prisma-purchasable-variant.repository.ts) — port, model và adapter của hàm trên.

### `product/`

Sản phẩm, biến thể và ảnh.

- `domain/` — [`product.model.ts`](./product/domain/product.model.ts) (model và const `ProductStatus`/`VariantStatus`/`Gender`), [`product-search.ts`](./product/domain/product-search.ts) (bộ lọc storefront), hằng số SKU và ảnh.
- `application/` — `ProductService` (storefront), `AdminProductService`, `AdminProductVariantService` (tạo Biến thể kèm dòng tồn kho qua `InventoryService`, Giá bán qua `PricingService`), `AdminProductImageService`; `ports/` có `ProductRepository`, `ProductStorefrontRepository`, `ProductImageRepository`.
- `infrastructure/` — adapter Prisma của ba port, [`product-search.query.ts`](./product/infrastructure/product-search.query.ts) (raw SQL lọc/sắp theo Giá áp dụng), `product-prisma.ts` (include chung, kiểm enum), `testing/` (helper unit test).
- `presentation/` — DTO và mapper dùng chung hai bề mặt, gồm [`presigned-image-upload-response.dto.ts`](./product/presentation/presigned-image-upload-response.dto.ts) mà Category cũng dùng.
- `admin/` và `storefront/` — `controllers/` và `dto/`.

### `product-option/`

Kích cỡ và màu sắc dùng chung cho Biến thể.

- `domain/product-option.model.ts`, `application/product-option.service.ts` (cũng là service công khai cho product: `findSize`, `findColor`), `application/ports/product-option.repository.ts`, `infrastructure/prisma-product-option.repository.ts`.
- `presentation/` — `SizeResponseDto`, `ColorResponseDto`, `SizeSummaryDto`/`ColorSummaryDto`.
- `admin/` (`controllers/`, `dto/` kèm decorator `OptionCode`) và `storefront/controllers/`.

### `pricing/`

Giá khuyến mãi của Biến thể.

- `domain/` — [`sale-price.model.ts`](./pricing/domain/sale-price.model.ts) và [`sale-price-status.ts`](./pricing/domain/sale-price-status.ts).
- `application/` — `AdminSalePriceService`, [`pricing.service.ts`](./pricing/application/pricing.service.ts) (`PricingService` công khai trong `catalog`), `ports/sale-price.repository.ts`.
- `infrastructure/` — `prisma-sale-price.repository.ts` và [`active-sale-prices.ts`](./pricing/infrastructure/active-sale-prices.ts) (cart còn gọi thẳng đến task 45).
- `admin/` — `controllers/` và `dto/`.

## Ghi chú cấu trúc

- Category tách port (`category/application/ports/`) và adapter Prisma (`category/infrastructure/`).
- Mọi feature (category, product, product-option, pricing) theo kiến trúc chung: chỉ `infrastructure/` dùng Prisma; feature gọi nhau qua `domain/`, `presentation/` và service công khai `application/<feature>.service.ts`.
- Các file `*.spec.ts` là kiểm thử cho domain, DTO, client hoặc service tương ứng; `category-test-providers.ts` là helper phục vụ test.
