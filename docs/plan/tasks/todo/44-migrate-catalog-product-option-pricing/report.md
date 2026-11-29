# Report: task 44, chuyển catalog/product, product-option, pricing và tạo CatalogService

## Số file trước và sau

| Feature          | Trước (spec) | Sau (spec) |
| ---------------- | ------------ | ---------- |
| `product`        | 36 (7)       | 47 (7)     |
| `product-option` | 12 (1)       | 15 (1)     |
| `pricing`        | 9 (1)        | 12 (1)     |

Thêm 4 file ở gốc `catalog/` (`application/catalog.service.ts`, `application/ports/purchasable-variant.repository.ts`, `domain/purchasable-variant.model.ts`, `infrastructure/prisma-purchasable-variant.repository.ts`) và helper dùng chung `src/infrastructure/database/testing/fake-transaction-context.ts`. File lớn nhất: `admin-product.controller.ts` 198 dòng tính, `admin-sale-price.service.ts` 136, `admin-product.service.ts` 119. `admin-product.service.ts` ra khỏi `MAX_LINES_TEMPORARY_EXEMPT`.

## Khác biệt và diễn giải so với spec

1. **Mục 2 (product đọc tồn kho):** `product.service.ts` không đọc bảng `inventory`; chỗ duy nhất product đụng `inventory` là `AdminProductService.createVariant` **ghi** dòng 0/0. Để không ghi bảng của module khác, thêm `InventoryService.createEmptyLevel(variantId)` (port `InventoryRepository.createLevel`, adapter Prisma); catalog gọi trong cùng `TransactionRunner.run()` với việc tạo Biến thể, nên hai dòng vẫn cùng tồn tại hoặc cùng không (ticket 05: lời gọi service công khai trong `run()` nhập vào giao dịch).
2. **`active-sale-prices.ts`** (mục 4): `cart` (chưa chuyển, task 45) import thẳng hàm này, còn spec nói chưa đổi cart. Hàm chuyển nguyên trạng từ `pricing/domain/` sang `pricing/infrastructure/` (nhận `Pick<PrismaService, 'salePrice'>`), `PrismaSalePriceRepository.findActive` dùng lại; cart chỉ đổi một dòng import, hành vi không đổi. Task 45 xoá chỗ cart gọi.
3. **`sale-price-guards.ts`** không giữ được trong `domain/` vì cả ba hàm đều dùng Prisma: `isSalePriceOverlap` và `lockVariants` vào `PrismaSalePriceRepository`; `assertPriceAboveSalePrices` thành `PricingService.assertPriceAboveSalePrices` (query `findBlockingPrice` ở adapter). File bị xoá.
4. **Service công khai giữa feature** (luật 6): `PricingService` (`pricing/application/pricing.service.ts`: `findActiveSalePrices`, `assertPriceAboveSalePrices`) cho product; `ProductOptionService` thêm `findSize`/`findColor` thay cho việc product đọc bảng `sizes`/`colors`.
5. **Port product** chia theo nhóm use case: `ProductRepository` (Back-office), `ProductStorefrontRepository` (đọc công khai, chạy `productSearchSql`), `ProductImageRepository`. Đọc bảng `categories` (kiểm Danh mục tồn tại/hiển thị) nằm trong adapter product như trước; cùng module nên không qua `CategoryService`.
6. **Tách `admin-product.service.ts`**: phần Biến thể sang `AdminProductVariantService`. Controller **không tách** dù spec ghi 216 dòng: tính theo luật `max-lines` (bỏ dòng trống và comment) nó 198 dòng; tách class sẽ đổi `operationId` (`AdminProductController_*`) trong `openapi.json`.
7. **Lỗi trùng/race** chuyển từ service xuống adapter, giữ message: trùng slug, SKU, size×màu, mã size/màu (thêm `isUniqueViolation` vào `prisma-error.util.ts`, `writeUnique` dùng lại), race ảnh primary, trùng khoảng Giá khuyến mãi. Ràng buộc `sale_prices_no_overlap` không `DEFERRABLE` nên lỗi xảy ra ngay ở câu lệnh, adapter bắt được như service cũ bắt quanh transaction.
8. `toSlugOrThrow` ném `BadRequestException` (common); `AdminProductService` gọi `toSlug` và tự ném `InvalidInputError` cùng message, như task 43.
9. **Enum cho DTO/Swagger**: `ProductStatus`, `VariantStatus`, `Gender` thành const trong `product/domain/product.model.ts`; `product-prisma.ts` kiểm lúc biên dịch tập giá trị khớp enum Prisma. `PRODUCT_SORTS` chuyển sang `domain/product-search.ts`. `openapi.json` không đổi.
10. **`CatalogService.getPurchasableVariants(variantIds, { lockForUpdate?, at? })`**: trả thêm `sku` (checkout cần cho dòng đơn) và nhận `at` (checkout tính theo `now` của nó). Giá là `bigint` để task 46 giữ được `safeAmount` của checkout. Id không bán được không có trong kết quả; thứ tự không theo đầu vào.
11. **Service trả DTO**: `ProductService`, `AdminProductService`, `AdminProductVariantService`, `AdminProductImageService` vẫn gọi mapper trong `presentation/` (`toVariantResponse`, `toImageResponse`) như trước; `AdminSalePriceService` trả `SalePriceView` (domain), cùng hình dạng `SalePriceResponseDto`.
12. **Test** (không thêm/xoá test): 5 spec dùng Prisma giả chuyển sang `infrastructure/` của feature và chạy service qua adapter thật trên Prisma giả nhờ `fakeTransactionContext` dùng chung (Category dùng lại helper này). Ở product, service của feature/module khác là bản giả đọc/ghi cùng Prisma giả (`findSize`/`findColor`, `createEmptyLevel` ghi `inventory.create`), nên assert như `tx.inventory.create` giữ nguyên. Chỉ đổi lớp lỗi mong đợi và cách dựng service. Số test catalog 141 trước và sau; toàn bộ 403.
13. Lint: `MIGRATED_MODULES` thay `catalog/category` bằng `catalog`. Probe import `PrismaService` và port của feature khác từ `product/application/` bị chặn như mong đợi.

## Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (0 lỗi, chỉ cảnh báo có sẵn), `npm run lint:boundaries:check`, `npm run agents:check`: đạt.
- `npm test`: 50 file, 403 test đạt.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/catalog | grep -v /infrastructure/` rỗng; `domain/` và `application/` không ném HTTP exception.
- `npm run test:e2e` chỉ chạy trên CI (DB cục bộ là DB dev).

## Bug phát hiện, không sửa

- `AdminSalePriceService.create` chạy `Promise.all` nhiều câu `create` trên cùng client giao dịch; Prisma tuần tự hoá, một câu lỗi làm rollback cả giao dịch như trước.
- Chưa có test cho `CatalogService.getPurchasableVariants`, `PricingService` và các adapter mới (giai đoạn test được hoãn); cần có trước khi task 45/46 chuyển cart/checkout sang dùng.

## Code review

Review nhánh mức high: không có lỗi do thay đổi này gây ra. Các điểm ghi nhận, không sửa trong PR refactor:

- **Bug có sẵn — `UpdateImageDto` nhận `storageKey`.** DTO là `PartialType(OmitType(CreateImageDto, ['colorId']))` nên `PATCH /admin/products/:id/images/:imageId` ghi `storageKey` bất kỳ mà không qua `isImageKeyOf`/`assertUploaded`. Đề xuất ticket: giới hạn DTO ở `altText`, `sortOrder`, `isPrimary`.
- **Bug có sẵn — thứ tự khoá.** `PrismaSalePriceRepository.lockVariants` khoá `product_variants` không có `ORDER BY id`, còn `getPurchasableVariants({ lockForUpdate })` khoá theo id tăng dần; khi checkout dùng hàm này (task 46), tạo/sửa Giá khuyến mãi trên cùng tập Biến thể có thể deadlock. Đề xuất sửa trước hoặc cùng task 46.
- **Bug có sẵn — `primaryRace`** đổi mọi `P2002` trên `product_images` thành 409 "retry" mà không kiểm tên index.
- `cart` import `pricing/infrastructure/active-sale-prices.ts` (mục 2): tạm thời đến task 45; lint không bắt vì cart chưa chuyển.
- Service product vẫn trả DTO/mapper của `presentation/` và `storefront/dto` (mục 11); đổi sang trả domain và map ở controller là việc riêng, không đổi hành vi.
