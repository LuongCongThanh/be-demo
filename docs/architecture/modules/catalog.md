# Module `catalog`

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../02-modules.md`](../02-modules.md). Nguồn nghiệp vụ: [business/04](../../business/04-business-rules.md) §1 (BR-CAT-*), [business/03](../../business/03-user-stories.md) E1, E8.

## 1. Trách nhiệm

- Sở hữu: Danh mục nhiều cấp, Sản phẩm, Biến thể size × màu, danh sách size, bảng màu, ảnh theo màu, tìm kiếm/lọc/sắp xếp storefront, số liệu bán chạy.
- Không sở hữu: Giá khuyến mãi (`pricing`), Tồn kho (`inventory`). Storefront hiển thị "Hết hàng" (BR-CAT-08) bằng cách hỏi `inventory`.

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.2](../11-database.md#42-catalog).

- `categories` — cây Danh mục
- `products` — Sản phẩm
- `sizes`, `colors` — danh sách size/màu dùng chung
- `product_variants` — Biến thể size × màu, mang SKU và Giá bán
- `product_images` — ảnh theo màu
- `product_sales_stats` — số liệu bán chạy 30 ngày

## 3. Interface cho module khác

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` (có từ task 39) và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                                                             | Dùng bởi                                      |
| ------------------------------------------------------------------------------- | --------------------------------------------- |
| `getSellableVariants(ids)` → tên, SKU, size, màu, Giá bán, cân nặng, trạng thái | `cart`, `ordering` (bản chụp), `pricing`      |
| `assertVariantSellable(id)`                                                     | `cart` (US-202 AC2)                           |
| `markSkuLocked(variantIds)`                                                     | `ordering` khi tạo đơn đầu tiên chứa Biến thể |

## 4. API

| Method | Path                                              | Actor     | Ghi chú                                                                                                                                     |
| ------ | ------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/categories`                                     | mọi người | Cây danh mục                                                                                                                                |
| `GET`  | `/products`                                       | mọi người | `category`, `size`, `color`, `priceMin/Max` (theo Giá áp dụng), `q`, `sort` = `newest`/`price_asc`/`price_desc`/`best_selling` (US-101–103) |
| `GET`  | `/products/slug/:slug`                            | mọi người | Biến thể, ảnh theo màu, Giá áp dụng, còn hàng (US-104)                                                                                      |
| `CRUD` | `/admin/categories`                               | admin     | US-801                                                                                                                                      |
| `CRUD` | `/admin/products`, `/admin/products/:id/variants` | admin     | US-802; sinh ma trận Biến thể                                                                                                               |
| `POST` | `/admin/products/:id/publish` · `/archive`        | admin     | US-803                                                                                                                                      |
| `POST` | `/admin/products/:id/images`                      | admin     | Upload lên object storage, gắn màu                                                                                                          |
| `CRUD` | `/admin/sizes`, `/admin/colors`                   | admin     | US-805; xoá → ẩn nếu đã dùng                                                                                                                |

## 5. Luồng

### 5.1. Tìm kiếm (BR-CAT-13)

Chuẩn hoá từ khoá: trim, lowercase, bỏ dấu tiếng Việt (gồm `đ → d`); rỗng → không lọc. Truy vấn `search_name LIKE '%' || :q || '%'` (cột generated, index GIN trigram `pg_trgm`), kết hợp với bộ lọc và sắp xếp. Không fuzzy.

### 5.2. Xoá và lưu trữ

Sản phẩm/Biến thể đã có trong đơn không xoá cứng, chỉ `archived` (BR-CAT-09). Danh mục còn Sản phẩm hoặc Danh mục con → `409` kèm số lượng (ADR 0001).

## 6. Sự kiện

| Phát | Nghe                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------- |
| —    | `ordering.order-placed`, `ordering.order-paid` không cần; số bán chạy tính từ `order_items` bằng job |

## 7. Job

| Job           | Tần suất | Hành vi                                                                                                                           |
| ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Tính bán chạy | Mỗi đêm  | Tổng số lượng Dòng đơn hàng của đơn đã vào `PLACED`, chưa huỷ, không Hoàn hàng, trong 30 ngày (BR-CAT-12) → `product_sales_stats` |

## 8. Bao phủ

BR-CAT-01–13; US-101–104, US-801–803, US-805; ADR 0001.

## 9. Câu hỏi mở

- Đọc dữ liệu đơn cho job bán chạy: qua view do `ordering` cung cấp hay đặt job ở `reporting`? Đề xuất: `reporting` tính và ghi qua interface của `catalog`.

## Category content — triển khai 2026-11-19

[Spec và contract](../../plan/tasks/done/24-category-content/spec.md), [hướng dẫn consumer](../../plan/tasks/done/24-category-content/guide.md).

- GET `/categories` và `/categories/:id` nhận `locale=vi|en`, default vi; name theo locale và giữ nameVi/nameEn; ảnh optional URL nullable. Slug không đổi khi rename/move/locale.
- POST/PATCH admin category nhận nameEn tùy chọn để sửa tay; null yêu cầu dịch lại. GET admin trả tên Việt, trạng thái dịch và hai storage keys/URLs; không lộ version/lease.
- POST `/admin/categories/:id/translation/retry` chỉ quyền category manage; reset PENDING, giữ tên Anh hiện tại tới khi có kết quả mới.
- POST `/admin/categories/:id/images/:slot/presign`, PATCH `/admin/categories/:id/images/:slot` với slot thumbnail/banner. Upload trực tiếp Cloudinary; attach kiểm file thật, ≤5MB JPEG/PNG/WebP. Null gỡ ảnh.
- Worker poll mỗi 5 giây, batch 10, lease 60 giây, timeout Google 10 giây; chỉ bật khi có GOOGLE_TRANSLATE_API_KEY. Claim/complete có điều kiện version/status/lease; lỗi FAILED chờ retry. Không gọi HTTP trong transaction. API ghi không đợi dịch.
- Hidden branch không truy cập/filter được, filter cha bỏ nhánh con ẩn; search không có categoryId giữ quy tắc sản phẩm hiện có.

### Tương thích locale — ticket 01

Bản dịch Anh hiện nằm trong `category_translations` (PK categoryId + locale), không còn dùng cột legacy làm nguồn dữ liệu. `nameEn`/`translationStatus` trên mọi response và request cũ là adapter cho `en`, kể cả response gắn ảnh. `categories.name` giữ nguồn Việt, `sourceVersion` tăng khi rename; revision/lease thuộc từng bản dịch. Worker chỉ nhận `en` PENDING, ghi có điều kiện theo sourceVersion/revision/lease, giữ manual/review và bỏ kết quả cũ sau rename/manual/retry/delete. Chưa thêm API quản lý ngôn ngữ trong ticket này. Rollout phải dừng writer cũ trước migration; xem hướng dẫn task category.

### Biên tập bản dịch theo locale — ticket 03

Admin đọc danh sách `{ locale, name, status, updatedAt }`; không trả revision,
source version, generation hay lease ra contract. PATCH nhận chuỗi không rỗng để
đặt MANUAL hoặc `name: null` để xóa override và đưa đúng locale về PENDING. Retry
riêng locale giữ tên hiện có tới khi dịch thành công; endpoint retry cũ và
`nameEn` vẫn chiếu vào cùng dòng `en`. `vi` không phải locale đích; locale khác
phải được cấu hình và bật. Ghi biên tập/retry dùng transaction, advisory lock
chung với enable/disable locale và row lock category, sau đó conditional write
theo source version, revision và generation. Worker vẫn dùng lease/conditional
completion, nên kết quả đang chạy không thể ghi đè edit, rename, retry, disable
hoặc delete đã commit.

## As-built — triển khai hiện tại (2026-11-22)

Phần này mô tả runtime trong `src/modules/catalog/**`. `CatalogModule` đăng ký product, product-option và sale price, đồng thời import `CategoryModule`. Category đã theo kiến trúc chung (ADR 0015, task 43): service trong `application/` chỉ gọi port (abstract class) trong `application/ports/`, adapter Prisma trong `infrastructure/` tham gia giao dịch qua `TransactionRunner`; ảnh dùng port `ImageStorage` dùng chung. Các feature Catalog còn lại vẫn dùng `PrismaService` trực tiếp. `ProductService` đọc cây hiển thị từ helper thuần của Category và giá khuyến mãi qua helper trong pricing; `AdminProductService` tạo inventory row `quantity=0` khi tạo Biến thể và gọi helper khóa/kiểm giá trong pricing.

| File                                                                    | Trách nhiệm, symbol chính và phụ thuộc đáng kể                                                                                                                                                                       |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/catalog/catalog.module.ts`                                 | `CatalogModule`: composition root cho product, product-option và sale price; import `CategoryModule`, `PassportModule` và `StorageModule`.                                                                           |
| `src/modules/catalog/category/category.module.ts`                       | `CategoryModule`: import `AdminCategoryModule` và `StorefrontCategoryModule`.                                                                                                                                        |
| `src/modules/catalog/category/category-core.module.ts`                  | `CategoryCoreModule`: bind năm port Category sang adapter (`useExisting`), import và re-export `StorageModule` (`ImageStorage`), export port và `CategoryLanguageService`; chạy worker `CategoryTranslationService`. |
| `src/modules/catalog/category/admin/admin-category.module.ts`           | `AdminCategoryModule`: import `CategoryCoreModule`, đăng ký Admin controllers và `AdminCategoryService`, `AdminCategoryImageService`, `AdminCategoryTranslationService`.                                             |
| `src/modules/catalog/category/storefront/storefront-category.module.ts` | `StorefrontCategoryModule`: import `CategoryCoreModule`, đăng ký Storefront controllers và `CategoryService`.                                                                                                        |

### API hiện tại

| Method                    | Path                                                                                                                          | Hành vi hiện tại                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `GET`                     | `/categories`, `/categories/:id`                                                                                              | Cây/chi tiết Danh mục hiển thị; `locale` phải được bật, mặc định `vi`.                                         |
| `GET`                     | `/languages`                                                                                                                  | Ngôn ngữ nội dung Danh mục đang bật, public.                                                                   |
| `GET`                     | `/admin/categories`, `/admin/categories/:id`                                                                                  | Danh sách phân trang/chi tiết, gồm Danh mục ẩn; STAFF/ADMIN đọc.                                               |
| `POST`, `PATCH`, `DELETE` | `/admin/categories`, `/admin/categories/:id`                                                                                  | ADMIN tạo, sửa/chuyển cây/ẩn, xóa lá rỗng; không xóa được khi có con hoặc Sản phẩm.                            |
| `POST`, `PATCH`           | `/admin/categories/:id/images/:slot/presign`, `/admin/categories/:id/images/:slot`                                            | Tải trực tiếp và gắn/gỡ ảnh `thumbnail` hoặc `banner`; kiểm chứng tệp qua Cloudinary.                          |
| `POST`, `GET`, `PATCH`    | `/admin/categories/:id/translation/retry`, `/admin/categories/:id/translations`, `/admin/categories/:id/translations/:locale` | Retry tiếng Anh tương thích; đọc/sửa bản dịch theo locale. `POST .../translations/:locale/retry` retry locale. |
| `GET`, `PATCH`            | `/admin/languages`, `/admin/languages/:locale`                                                                                | Đọc và bật/tắt ngôn ngữ nội dung Danh mục.                                                                     |
| `GET`                     | `/products`                                                                                                                   | Danh sách sản phẩm ACTIVE, filter/search/sort và giá tổng hợp bằng raw SQL; phân trang.                        |
| `GET`                     | `/products/slug/:slug`, `/products/:id`                                                                                       | Chi tiết theo slug hoặc UUID, với Biến thể ACTIVE, ảnh và giá khuyến mãi đang hiệu lực.                        |
| `GET`                     | `/products/:id/variants`, `/products/:id/variants/:variantId`                                                                 | Danh sách/chi tiết Biến thể ACTIVE.                                                                            |
| `GET`, `POST`, `PATCH`    | `/admin/products`, `/admin/products/:id`                                                                                      | Back-office list/detail/create/update. Không có DELETE; chuyển trạng thái qua archive/unarchive.               |
| `POST`                    | `/admin/products/:id/archive`, `/admin/products/:id/unarchive`                                                                | Đổi trạng thái Sản phẩm; archive/unarchive lặp lại an toàn.                                                    |
| `POST`, `PATCH`           | `/admin/products/:id/variants`, `/admin/products/:id/variants/:variantId`                                                     | Tạo/cập nhật Biến thể; có route archive/unarchive riêng cho Biến thể.                                          |
| `POST`, `PATCH`, `DELETE` | `/admin/products/:id/images/presign`, `/admin/products/:id/images`, `/admin/products/:id/images/:imageId`                     | Presign, gắn, sửa và xóa ảnh sản phẩm.                                                                         |
| `GET`                     | `/sizes`, `/colors`                                                                                                           | Storefront nhận danh sách Size/Bảng màu không ẩn.                                                              |
| `GET`, `POST`, `PATCH`    | `/admin/sizes`, `/admin/sizes/:id`, `/admin/colors`, `/admin/colors/:id`                                                      | Back-office đọc/ghi Size và Bảng màu; không có DELETE.                                                         |

### Kiểm kê runtime theo file

Các đường dẫn dưới đây kiểm kê các file TypeScript chính trong catalog ngoài phần sale price (được kiểm kê ở `pricing.md`). Các DTO là hợp đồng validation/serialization của controller, không phải service/interface liên module.

#### Category

| File                                                                                        | Trách nhiệm, symbol chính và phụ thuộc đáng kể                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/catalog/category/domain/models/category.model.ts`                              | `Category`, `CategoryTranslation`, `CategoryLanguage`, `CategoryWithTranslations`, `CategoryTranslationStatus` (const cùng giá trị enum Prisma).                                                                                                                                                                 |
| `src/modules/catalog/category/domain/errors/category-errors.ts`                             | `CategorySlugConflictError extends ConflictError`: adapter ném khi trùng slug.                                                                                                                                                                                                                                   |
| `src/modules/catalog/category/domain/image/category-image.constants.ts`                     | `CATEGORY_IMAGE_FORMATS`, `CATEGORY_IMAGE_MAX_BYTES`, `categoryImagePrefix`, `isCategoryImageKey`: quy tắc storage key.                                                                                                                                                                                          |
| `src/modules/catalog/category/domain/image/category-image-slot.enum.ts`                     | `CategoryImageSlot`: slot ảnh thumbnail/banner.                                                                                                                                                                                                                                                                  |
| `src/modules/catalog/category/domain/localization/category-locale.ts`                       | `CATEGORY_SUPPORTED_LOCALES`, `CategoryLocale`, `isCategoryLocale`.                                                                                                                                                                                                                                              |
| `src/modules/catalog/category/domain/tree/category-tree.ts`                                 | `buildVisibleTree`, `isEffectivelyVisible`: dựng cây và xét ẩn theo tổ tiên (product cũng dùng).                                                                                                                                                                                                                 |
| `src/modules/catalog/category/application/ports/category.repository.ts`                     | `CategoryRepository`: bảng `categories` (cây, nội dung, ảnh, xoá) và khoá advisory di chuyển cây.                                                                                                                                                                                                                |
| `src/modules/catalog/category/application/ports/category-language.repository.ts`            | `CategoryLanguageRepository`: bảng `category_languages` và khoá advisory ngôn ngữ.                                                                                                                                                                                                                               |
| `src/modules/catalog/category/application/ports/category-translation.repository.ts`         | `CategoryTranslationRepository`: bảng `category_translations`, khoá dòng Danh mục khi sửa bản dịch.                                                                                                                                                                                                              |
| `src/modules/catalog/category/application/ports/category-translation-job.repository.ts`     | `CategoryTranslationJobRepository`: hàng đợi lease của worker dịch.                                                                                                                                                                                                                                              |
| `src/modules/catalog/category/application/ports/category-translator.port.ts`                | `CategoryTranslator`: dịch máy tên Danh mục.                                                                                                                                                                                                                                                                     |
| `src/modules/catalog/category/application/admin-category.service.ts`                        | `AdminCategoryService`: tạo (sinh slug, dòng bản dịch theo ngôn ngữ đang bật), sửa nội dung/di chuyển cây có kiểm vòng lặp, xoá rỗng; `TransactionRunner` cho tạo và di chuyển.                                                                                                                                  |
| `src/modules/catalog/category/application/admin-category-image.service.ts`                  | `AdminCategoryImageService`: presign, kiểm ảnh/slot/key và gắn/gỡ ảnh qua `ImageStorage`.                                                                                                                                                                                                                        |
| `src/modules/catalog/category/application/admin-category-translation.service.ts`            | `AdminCategoryTranslationService`: thử lại, liệt kê và sửa bản dịch theo locale trong giao dịch.                                                                                                                                                                                                                 |
| `src/modules/catalog/category/application/category-language.service.ts`                     | `CategoryLanguageService`: liệt kê, bật/tắt và xác nhận locale; bật locale tạo dòng bản dịch cho mọi Danh mục.                                                                                                                                                                                                   |
| `src/modules/catalog/category/application/category-translation.service.ts`                  | `CategoryTranslationService`: worker poll/lease batch, gọi `CategoryTranslator` và ghi kết quả có điều kiện.                                                                                                                                                                                                     |
| `src/modules/catalog/category/application/category.service.ts`                              | `CategoryService`: cây và chi tiết Danh mục hiển thị cho storefront.                                                                                                                                                                                                                                             |
| `src/modules/catalog/category/infrastructure/prisma-category.repository.ts`                 | `PrismaCategoryRepository`: adapter `CategoryRepository`; đổi `P2002` slug sang `CategorySlugConflictError`, `P2025` khi sửa đồng thời sang `null`, `P2003` khi xoá sang `restricted`.                                                                                                                           |
| `src/modules/catalog/category/infrastructure/prisma-category-language.repository.ts`        | `PrismaCategoryLanguageRepository`.                                                                                                                                                                                                                                                                              |
| `src/modules/catalog/category/infrastructure/prisma-category-translation.repository.ts`     | `PrismaCategoryTranslationRepository`.                                                                                                                                                                                                                                                                           |
| `src/modules/catalog/category/infrastructure/prisma-category-translation-job.repository.ts` | `PrismaCategoryTranslationJobRepository`: chạy ngoài request nên dùng `PrismaService` thường qua `txHost.tx`.                                                                                                                                                                                                    |
| `src/modules/catalog/category/infrastructure/category-prisma-selects.ts`                    | `categoryTranslations` include và `assertTransactionActive` cho các khoá chỉ có nghĩa trong giao dịch.                                                                                                                                                                                                           |
| `src/modules/catalog/category/infrastructure/category-translation.client.ts`                | `CategoryTranslationClient`: adapter `CategoryTranslator` gọi Google Cloud Translation v2 qua `ConfigService`.                                                                                                                                                                                                   |
| `src/modules/catalog/category/infrastructure/testing/category-test-providers.ts`            | Hỗ trợ unit test: adapter thật trên Prisma giả, `TransactionHost`/`TransactionRunner` giả.                                                                                                                                                                                                                       |
| `src/modules/catalog/category/admin/controllers/admin-category.controller.ts`               | `AdminCategoryController`: CRUD, thử lại/liệt kê/sửa bản dịch; permission category.                                                                                                                                                                                                                              |
| `src/modules/catalog/category/admin/controllers/admin-category-image.controller.ts`         | `AdminCategoryImageController`: presign/gắn ảnh theo slot; response dùng `PresignedImageUploadResponseDto` của `product/presentation/`.                                                                                                                                                                          |
| `src/modules/catalog/category/admin/controllers/admin-category-language.controller.ts`      | `AdminCategoryLanguageController`: liệt kê và bật/tắt locale.                                                                                                                                                                                                                                                    |
| `src/modules/catalog/category/admin/dto/**`                                                 | DTO input/response Back-office: `CreateCategoryDto`, `UpdateCategoryDto`, `UpdateCategoryTranslationDto`, `CategoryResponseDto`, `PaginatedCategoryResponseDto`, `CategoryTranslationResponseDto`, `PresignCategoryImageDto`, `SetCategoryImageDto`, `UpdateCategoryLanguageDto`, `CategoryLanguageResponseDto`. |
| `src/modules/catalog/category/admin/mappers/category-response.mapper.ts`                    | `adminCategory`: Danh mục → response admin (URL ảnh qua `ImageStorage`).                                                                                                                                                                                                                                         |
| `src/modules/catalog/category/storefront/controllers/category.controller.ts`                | `CategoryController`: `GET /categories` và `/:id`; kiểm locale qua `CategoryLanguageService`.                                                                                                                                                                                                                    |
| `src/modules/catalog/category/storefront/controllers/category-language.controller.ts`       | `CategoryLanguageController`: ngôn ngữ storefront đang bật.                                                                                                                                                                                                                                                      |
| `src/modules/catalog/category/storefront/dto/**`                                            | `CategoryLocaleQueryDto`, `CategoryTreeNodeDto`, `PublicCategoryResponseDto`, `CategoryLanguageResponseDto`.                                                                                                                                                                                                     |
| `src/modules/catalog/category/storefront/mappers/category-response.mapper.ts`               | `publicCategory`, `publicCategoryTree`: chọn locale và URL ảnh cho storefront.                                                                                                                                                                                                                                   |

#### Product

| File                                                                                   | Trách nhiệm, symbol chính và phụ thuộc đáng kể                                                                                                                                                              |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/catalog/product/controllers/admin/admin-product.controller.ts`            | `AdminProductController`: back-office Sản phẩm/Biến thể/ảnh và lifecycle; gọi `AdminProductService`, `AdminProductImageService`, các DTO, authorization.                                                    |
| `src/modules/catalog/product/controllers/storefront/product.controller.ts`             | `ProductController`: public list/detail theo slug hoặc UUID và variant routes; `GET /products/slug/:slug` phân biệt với `GET /products/:id`; gọi `ProductService`.                                          |
| `src/modules/catalog/product/domain/product.constants.ts`                              | `SKU_PATTERN`, `VARIANT_INCLUDE`: quy tắc SKU và include/options Prisma cho Biến thể.                                                                                                                       |
| `src/modules/catalog/product/domain/product-image.constants.ts`                        | `IMAGE_CONTENT_TYPES`, `IMAGE_FORMATS`, `IMAGE_MAX_BYTES`, `imageKeyPrefix`, `isImageKeyOf`: giới hạn và kiểm storage key ảnh.                                                                              |
| `src/modules/catalog/product/domain/product-search.query.ts`                           | `productSearchSql`: raw SQL filter/sort/count danh sách, giá khuyến mãi, search không phân biệt dấu; dùng Prisma SQL, query DTO và Gender.                                                                  |
| `src/modules/catalog/product/dto/admin/admin-list-products-query.dto.ts`               | `AdminListProductsQueryDto`: lọc/phân trang back-office theo category/status/query.                                                                                                                         |
| `src/modules/catalog/product/dto/admin/create-image.dto.ts`                            | `CreateImageDto`: dữ liệu gắn ảnh đã upload.                                                                                                                                                                |
| `src/modules/catalog/product/dto/admin/create-product.dto.ts`                          | `CreateProductDto`: input sản phẩm mới, enum Prisma và validation.                                                                                                                                          |
| `src/modules/catalog/product/dto/admin/create-variant.dto.ts`                          | `CreateVariantDto`: input tạo Biến thể, dùng quy tắc SKU.                                                                                                                                                   |
| `src/modules/catalog/product/dto/admin/paginated-product-response.dto.ts`              | `PaginatedProductResponseDto`: response danh sách admin có pagination metadata.                                                                                                                             |
| `src/modules/catalog/product/presentation/presigned-image-upload-response.dto.ts`      | `PresignedImageUploadResponseDto`: response upload trực tiếp dùng chung product/category.                                                                                                                   |
| `src/modules/catalog/product/dto/admin/presign-image.dto.ts`                           | `PresignImageDto`: input xin URL upload, kiểm content type/key rules.                                                                                                                                       |
| `src/modules/catalog/product/dto/admin/product-detail-response.dto.ts`                 | `ProductDetailResponseDto`: response admin chi tiết, ghép product, variant và image DTO.                                                                                                                    |
| `src/modules/catalog/product/dto/admin/update-image.dto.ts`                            | `UpdateImageDto`: input sửa metadata ảnh, mở rộng `CreateImageDto`.                                                                                                                                         |
| `src/modules/catalog/product/dto/admin/update-product.dto.ts`                          | `UpdateProductDto`: input cập nhật product/status, dùng enum Prisma và create DTO.                                                                                                                          |
| `src/modules/catalog/product/dto/admin/update-variant.dto.ts`                          | `UpdateVariantDto`: input cập nhật Biến thể, gồm enum/status Prisma.                                                                                                                                        |
| `src/modules/catalog/product/dto/shared/image-response.dto.ts`                         | `ImageResponseDto`: schema ảnh trả về.                                                                                                                                                                      |
| `src/modules/catalog/product/dto/shared/product-response.dto.ts`                       | `ProductResponseDto`: schema product dùng chung, trạng thái Prisma.                                                                                                                                         |
| `src/modules/catalog/product/dto/shared/variant-response.dto.ts`                       | `VariantResponseDto`: response Biến thể, gồm Size/Bảng màu tóm tắt.                                                                                                                                         |
| `src/modules/catalog/product/dto/storefront/list-products-query.dto.ts`                | `PRODUCT_SORTS`, `ProductSort`, `ListProductsQueryDto`: filter/sort storefront, pagination và enum Prisma.                                                                                                  |
| `src/modules/catalog/product/dto/storefront/paginated-product-list-response.dto.ts`    | `PaginatedProductListResponseDto`: response trang danh sách với item storefront.                                                                                                                            |
| `src/modules/catalog/product/dto/storefront/paginated-variant-response.dto.ts`         | `PaginatedVariantResponseDto`: response trang Biến thể storefront.                                                                                                                                          |
| `src/modules/catalog/product/dto/storefront/product-list-item-response.dto.ts`         | `ProductListItemResponseDto`: item danh sách, mở rộng product response với giá tổng hợp.                                                                                                                    |
| `src/modules/catalog/product/dto/storefront/storefront-product-detail-response.dto.ts` | `ActiveSalePriceDto`, `StorefrontVariantResponseDto`, `StorefrontProductDetailResponseDto`: chi tiết public có effective/sale price, ảnh và variant.                                                        |
| `src/modules/catalog/product/mappers/shared/product-image.mapper.ts`                   | `toImageResponse`: map ảnh DB và URL công khai từ `CloudinaryClient`.                                                                                                                                       |
| `src/modules/catalog/product/mappers/shared/variant-response.mapper.ts`                | `VariantWithOptions`, `toVariantResponse`: map Biến thể cùng Size/Bảng màu từ Prisma.                                                                                                                       |
| `src/modules/catalog/product/services/admin/admin-product-image.service.ts`            | `AdminProductImageService`: presign, kiểm chứng/gắn/sửa/xóa ảnh và storage best-effort; Prisma, Cloudinary, mapper/DTO.                                                                                     |
| `src/modules/catalog/product/services/admin/admin-product.service.ts`                  | `ProductDetail`, `AdminProductService`: CRUD, trạng thái, slug, variant và tạo inventory row; Prisma, storage, pagination, mapper; gọi trực tiếp `lockVariants`/`assertPriceAboveSalePrices` trong pricing. |
| `src/modules/catalog/product/services/storefront/product.service.ts`                   | `ProductService`: public list/detail/variants, lọc category visibility, ảnh và effective price; phụ thuộc category tree, raw query, Prisma, Cloudinary và helper sale-price.                                |

#### Product option

| File                                                                                      | Trách nhiệm, symbol chính và phụ thuộc đáng kể                                                                |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/modules/catalog/product-option/controllers/admin/admin-product-option.controller.ts` | `AdminProductOptionController`: admin list/create/update Size/Bảng màu; permission và `ProductOptionService`. |
| `src/modules/catalog/product-option/controllers/storefront/product-option.controller.ts`  | `ProductOptionController`: public `GET /sizes`, `/colors`, chỉ mục không ẩn.                                  |
| `src/modules/catalog/product-option/decorators/option-code.decorator.ts`                  | `IsOptionCode`: validator dùng lại cho mã Size/Bảng màu.                                                      |
| `src/modules/catalog/product-option/dto/admin/create-color.dto.ts`                        | `CreateColorDto`: input tạo Bảng màu, dùng `IsOptionCode` và validation.                                      |
| `src/modules/catalog/product-option/dto/admin/create-size.dto.ts`                         | `CreateSizeDto`: input tạo Size, dùng `IsOptionCode` và validation.                                           |
| `src/modules/catalog/product-option/dto/admin/update-color.dto.ts`                        | `UpdateColorDto`: input sửa Bảng màu, mở rộng create DTO.                                                     |
| `src/modules/catalog/product-option/dto/admin/update-size.dto.ts`                         | `UpdateSizeDto`: input sửa Size, mở rộng create DTO.                                                          |
| `src/modules/catalog/product-option/dto/shared/color-response.dto.ts`                     | `ColorResponseDto`: response Bảng màu.                                                                        |
| `src/modules/catalog/product-option/dto/shared/option-summary.dto.ts`                     | `SizeSummaryDto`, `ColorSummaryDto`: dạng tóm tắt nhúng trong variant.                                        |
| `src/modules/catalog/product-option/dto/shared/size-response.dto.ts`                      | `SizeResponseDto`: response Size.                                                                             |
| `src/modules/catalog/product-option/services/shared/product-option.service.ts`            | `ProductOptionService`: list/create/update Size/Bảng màu; Prisma, DTO và Prisma unique-error mapping.         |

#### Test inventory

Các file dưới đây là unit/integration spec trong module và e2e thuộc đúng các thư mục catalog đã thống nhất; không bao gồm test identity hoặc test cross-cutting ngoài scope.

| File test                                                                            | Mục đích được kiểm chứng                                                                                                                   |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/modules/catalog/category/infrastructure/category-translation.client.spec.ts`    | Gọi dịch khi có credential; dịch Việt→Anh; không lộ lỗi provider/credential.                                                               |
| `src/modules/catalog/category/domain/tree/category-tree.spec.ts`                     | Dựng cây có thứ tự, loại nhánh ẩn và xử lý ancestor thiếu/vòng lặp an toàn.                                                                |
| `src/modules/catalog/category/admin/dto/category/create-category.dto.spec.ts`        | Validation tên bắt buộc, độ dài, trim và description tùy chọn.                                                                             |
| `src/modules/catalog/category/admin/dto/category/update-category.dto.spec.ts`        | Validation patch tùy chọn, trim và từ chối tên null/rỗng.                                                                                  |
| `src/modules/catalog/category/application/admin-category-image.service.spec.ts`      | Chỉ trả URL sau xác minh ảnh; xóa slot không phụ thuộc storage; thiếu category không được presign.                                         |
| `src/modules/catalog/category/infrastructure/admin-category*.service.spec.ts`        | Service + adapter Prisma trên Prisma giả: CRUD/slug/phân trang, bất biến cây, concurrency, vòng đời bản dịch, xoá và bản dịch theo locale. |
| `src/modules/catalog/category/infrastructure/category-language-race.spec.ts`         | Tạo Danh mục trong lúc bật locale không bỏ sót dòng bản dịch (khoá advisory).                                                              |
| `src/modules/catalog/category/application/category-translation.service.spec.ts`      | Worker xử lý PENDING, lease/hết lease, thiếu credential, lỗi và retry rõ ràng.                                                             |
| `src/modules/catalog/category/application/category.service.spec.ts`                  | Cây/chi tiết chỉ hiện category visible.                                                                                                    |
| `src/modules/catalog/product/dto/admin/admin-list-products-query.dto.spec.ts`        | Mặc định phân trang và validation UUID/status của query admin.                                                                             |
| `src/modules/catalog/product/dto/admin/create-product.dto.spec.ts`                   | Validation tên, category UUID và dữ liệu tạo sản phẩm.                                                                                     |
| `src/modules/catalog/product/dto/admin/update-product.dto.spec.ts`                   | Validation patch, trim, null và enum trạng thái.                                                                                           |
| `src/modules/catalog/product-option/services/shared/product-option.service.spec.ts`  | Ẩn/hiện option theo audience, chuẩn hóa hex, duplicate code và patch Size.                                                                 |
| `src/modules/catalog/product/services/admin/admin-product-image.service.spec.ts`     | Primary theo màu, xử lý collision và giới hạn ảnh theo product/color.                                                                      |
| `src/modules/catalog/product/services/admin/admin-product.service-lifecycle.spec.ts` | Publish/archive, lọc admin, tạo inventory cùng variant và quy tắc variant/SKU.                                                             |
| `src/modules/catalog/product/services/admin/admin-product.service.spec.ts`           | Tạo/đọc/sửa product, slug, category tồn tại và lỗi xung đột.                                                                               |
| `src/modules/catalog/product/services/storefront/product.service.spec.ts`            | Chỉ đọc product/variant ACTIVE; mapping variant và 404 khi ẩn/không thuộc product.                                                         |
| `test/admin/catalog/admin-sizes-colors.e2e-spec.ts`                                  | CRUD Size/Bảng màu qua API, quyền STAFF/ADMIN, hidden options, mã và FREESIZE.                                                             |
| `test/admin/catalog/categories.e2e-spec.ts`                                          | Admin tree/move/list, quyền, kiểm tra cycle và xóa category theo ADR 0001.                                                                 |
| `test/admin/catalog/products.e2e-spec.ts`                                            | Admin product/variant/image lifecycle, validation, quyền, SKU/option và inventory row.                                                     |
| `test/shared/catalog/categories.e2e-spec.ts`                                         | Contract category giữa audience: quyền/validation, locale, ảnh, translation và move đồng thời.                                             |
| `test/shared/catalog/products.e2e-spec.ts`                                           | Không có hard-delete route và FK RESTRICT khi product còn variant.                                                                         |
| `test/storefront/catalog/categories.e2e-spec.ts`                                     | Public tree thứ tự ổn định và ẩn toàn bộ nhánh khi ancestor bị ẩn.                                                                         |
| `test/storefront/catalog/products.e2e-spec.ts`                                       | Public visibility, variant/ảnh, option/filter và lọc category descendants/hidden ancestors.                                                |
| `test/system/catalog/category-locale-migration.e2e-spec.ts`                          | Migration locale giữ editorial state tiếng Anh cũ và identity category.                                                                    |

### Target so với hiện tại

| Chủ đề                            | Target trong tài liệu                                                                                          | Hiện trạng quan sát được                                                                                                                       |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Đường dẫn chi tiết theo slug      | `GET /products/slug/:slug` (đã theo quyết định issue 03; segment tường minh phân biệt UUID route).             | Đúng như target; đồng thời có `GET /products/:id` và các route đọc variant riêng.                                                              |
| Availability và interface catalog | Target mô tả hỏi `inventory` và các interface `getSellableVariants`, `assertVariantSellable`, `markSkuLocked`. | Các interface đó không được export/đăng ký trong module hiện tại. Product detail/list không đọc Tồn kho; tạo Biến thể chỉ ghi inventory row 0. |
| Media                             | Target ghi upload object storage.                                                                              | Product/category upload được presign và kiểm chứng qua `CloudinaryClient`; khác biệt provider/runtime được thể hiện trong service.             |
| Phạm vi category                  | Target mô tả CRUD và locale mức cơ bản.                                                                        | Có thêm category translations worker, quản lý locale và ảnh thumbnail/banner, với các route liệt kê ở trên.                                    |
