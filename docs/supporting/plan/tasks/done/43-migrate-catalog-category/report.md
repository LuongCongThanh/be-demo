# Report: task 43, chuyển feature catalog/category sang kiến trúc chung

## Số file trước và sau

- Trước: 61 file `.ts` trong `src/modules/catalog/category/` (13 spec). Hai adapter vượt giới hạn và nằm trong `MAX_LINES_TEMPORARY_EXEMPT`: `prisma-category.repository.ts` (233 dòng tính), `prisma-category-translation.persistence.ts` (235 dòng tính).
- Sau: 60 file `.ts` (12 spec). Lớn nhất: `application/admin-category.service.ts` 180 dòng tính, `infrastructure/prisma-category-translation.repository.ts` 143, `infrastructure/prisma-category.repository.ts` 138. Không file Category nào còn trong `MAX_LINES_TEMPORARY_EXEMPT`.
- Cây sau: `domain/` (giữ), `application/` (6 service + `ports/` 5 abstract class), `infrastructure/` (4 adapter Prisma, translation client, `category-prisma-selects.ts`, `testing/`), `admin/` và `storefront/` chỉ còn `controllers/`, `dto/`, `mappers/`, cùng 4 Nest module (Core/Admin/Storefront/Category) giữ nguyên.

## Khác biệt và diễn giải so với spec

1. **Port** (mục 2): 6 token `Symbol` bỏ hết. 4 port persistence cũ là 4 "góc nhìn" lên một adapter và cùng có `transaction(work: (tx) => ...)`; bỏ `transaction` thì service cần gọi các method trước đây chỉ có trên `tx`, nên port được chia lại theo bảng và nhóm use case, tên method giữ nguyên:
   - `CategoryRepository` (bảng `categories`, khoá advisory di chuyển cây),
   - `CategoryLanguageRepository` (bảng `category_languages`, khoá advisory ngôn ngữ),
   - `CategoryTranslationRepository` (bảng `category_translations`, khoá `FOR UPDATE` dòng Danh mục khi sửa bản dịch),
   - `CategoryTranslationJobRepository` (thay `CategoryTranslationWorkerPort`: hàng đợi lease của worker),
   - `CategoryTranslator` (thay `CategoryTranslationPort`).
     Mỗi port một adapter `Prisma*Repository extends <Port>`, bind `useExisting` trong `category-core.module.ts`. Thứ tự thao tác, điều kiện revision/sourceVersion/generation và thứ tự khoá (khoá ngôn ngữ → khoá dòng Danh mục) giữ nguyên.
2. **Giao dịch** (mục 3): service dùng `TransactionRunner.run()`, adapter dùng `txHost.tx`. `update` không đổi `parentId` vẫn chạy ngoài giao dịch như trước. Ba khoá chỉ có nghĩa trong giao dịch (`acquireCategoryTreeWriteLock`, `acquireCategoryLanguageWriteLock`, `lockCategoryForTranslationEdit`) ném `Error` thường nếu gọi ngoài `run()`, giống `inventory`/`voucher`. Worker dịch chạy ngoài request HTTP (không có ngữ cảnh CLS): `TransactionHost.tx` khi đó trả `PrismaService` thường, đã kiểm trong mã nguồn `@nestjs-cls/transactional` 4.0.2.
3. **Ảnh** (mục 4): `CategoryImageStorage` chỉ chuyển tiếp 3 method sang `CloudinaryClient`, cùng chữ ký với port `ImageStorage` dùng chung, không có hành vi riêng (slot key đã nằm ở `domain/image/`). Đã bỏ port và adapter `CloudinaryCategoryImageStorage`; service, controller và mapper dùng `ImageStorage`. `CategoryCoreModule` re-export `StorageModule` để controller của Admin/Storefront module inject được.
4. **Lỗi** (mục 5): xoá interceptor + spec (interceptor không được đăng ký ở đâu). `category-errors.ts` chỉ giữ `CategorySlugConflictError extends ConflictError`; 5 lớp còn lại không được ném ở đâu nên bỏ thay vì đổi gốc. Ngoài 3 file spec liệt kê, `admin-category.service.ts` và `admin-category-translation.service.ts` cũng ném HTTP exception; tất cả đổi sang `NotFoundError`/`ConflictError`/`InvalidInputError`/`UnprocessableError`, giữ message. `AllExceptionsFilter` trả cùng `{ statusCode, message, requestId }` cho cả hai loại.
5. `toSlugOrThrow` (`src/common/utils/`) ném `BadRequestException`, nên `AdminCategoryService` gọi `toSlug` và tự ném `InvalidInputError` với đúng message cũ (`Category name "<name>" does not produce a valid slug`). Không sửa `common/` vì product còn dùng hàm cũ.
6. **Swagger**: `CategoryTranslationResponseDto` (admin) import enum từ `#src/generated`, vi phạm luật 4. `CategoryTranslationStatus` thành const + type trong `domain/models/category.model.ts`, cùng giá trị và thứ tự với enum Prisma (cách làm của task 42). `openapi.json` không đổi.
7. `PresignedImageUploadResponseDto` nằm ở `product/dto/admin/` nhưng Category import; luật 6 chỉ cho import `presentation/` của feature khác. File chuyển nguyên trạng sang `product/presentation/` (task 44 cũng đưa DTO dùng chung của product về đây); tên class và Swagger không đổi.
8. **Lint** (tiêu chí migrated list): `scripts/generate-oxlint-boundaries.ts` chỉ biết cả module, còn thêm `catalog` sẽ bật luật cho product/product-option/pricing chưa chuyển. Generator nhận thêm dạng `<module>/<feature>` (`catalog/category`): bật luật 1–6 cho riêng feature đó, không thêm override cấp module. Task 44 thay `catalog/category` bằng `catalog`. `.claude/rules/module-architecture.md` và §9 của `docs/canonical/conventions/module-architecture-conventions.md` ghi cách này. Probe `scripts/oxlint-boundaries` vẫn xanh (79 test).
9. **Test** (sửa tối thiểu, không thêm/xoá test ngoài interceptor):
   - 4 spec `admin-category*.service.spec.ts` chạy service qua **adapter Prisma thật** trên Prisma giả (assert tham số Prisma), cùng bản chất với `category-language-race.spec.ts` ở mục 7. Chuyển cả 5 sang `infrastructure/`, giữ nguyên nội dung kiểm tra; chỉ đổi đường dẫn import, lớp lỗi mong đợi (`NotFoundException` → `NotFoundError`...) và setup. Đổi sang repository giả sẽ bỏ mất các assert tham số Prisma, nên không làm.
   - Helper `testing/category-test-setup.ts` chuyển thành `infrastructure/testing/category-test-providers.ts`: adapter thật + `TransactionHost`/`TransactionRunner` giả dựa trên `AsyncLocalStorage` (`run()` gọi `prisma.$transaction(cb)` của mock), để tiêu chí grep `PrismaService|#src/generated|@nestjs-cls` ngoài `infrastructure/` rỗng.
   - Spec ở `application/` (ảnh, storefront, worker) dùng object giả ép kiểu sang port.
   - Số test Category: 86 → 81 (đúng 5 test của interceptor bị xoá theo mục 5).
   - E2E: chỉ đổi import và cách dựng worker (`app.get(PrismaCategoryTranslationJobRepository)`, `new PrismaCategoryTranslationJobRepository({ tx: scopedPrisma })`); kịch bản giữ nguyên.
10. Tài liệu: `docs/canonical/architecture/modules/catalog.md` (bảng as-built Category, vốn đã lệch đường dẫn trước PR này), `docs/canonical/architecture/02-modules.md` §4.1 và §4.2, `src/modules/catalog/README.md`. `docs/supporting/research/mvp-coverage-baseline.md` còn một đường dẫn cũ (`category/controllers/admin/...`, đã sai trước PR này); đó là ảnh chụp nghiên cứu có ngày nên không sửa.

## Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (0 lỗi; chỉ còn cảnh báo cũ ở `cart.service.ts`, `email-throttler.guard.ts`), `npm run lint:boundaries:check`, `npm run agents:check`: đạt.
- `npm test`: 50 file, 403 test đạt.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/catalog/category | grep -v /infrastructure/` rỗng; `domain/` và `application/` không import HTTP exception.
- `npm run test:e2e` không chạy cục bộ (DB cục bộ là DB dev, e2e ghi dữ liệu và đổi trạng thái locale toàn cục); CI chạy đủ trên PostgreSQL riêng.

## Bug phát hiện, không sửa

- `AdminCategoryService.update` không đổi `parentId` đọc rồi ghi ngoài giao dịch; sửa đồng thời vẫn được chặn nhờ điều kiện `sourceVersion` + revision bản Anh trong câu `UPDATE` (trả 409), nên chỉ ghi nhận.
- `CategoryLanguageService.setEnabled` chạy `Promise.all` nhiều truy vấn trên cùng một client giao dịch; Prisma tuần tự hoá chúng nên đúng, nhưng không song song thật.

## Sửa theo code review

### Đã sửa

- Generator kiểm mục `MIGRATED_MODULES`: `<module>/<feature>` phải là feature có trong `MODULE_FEATURES`, và không được liệt kê cùng lúc `catalog` với `catalog/category` (override cấp module đứng sau sẽ thay luật tầng của feature mà không báo lỗi). Task 44 phải thay mục, không thêm.
- `infrastructure/category-prisma-selects.ts` có kiểm tra lúc biên dịch: tập giá trị `CategoryTranslationStatus` của domain phải bằng enum Prisma, để thêm giá trị vào schema mà quên domain thì `tsc` báo lỗi thay vì Swagger lặng lẽ thiếu giá trị.

### Ghi nhận, không sửa

- Khoá là method riêng trên port (`acquireCategoryTreeWriteLock`, `acquireCategoryLanguageWriteLock`, `lockCategoryForTranslationEdit`) thay vì `{ lockForUpdate: true }`: hai khoá đầu là khoá advisory không gắn với một lần đọc, khoá thứ ba là `SELECT ... FOR UPDATE` trả `sourceVersion`, giữ đúng thứ tự khoá cũ. Gọi ngoài `run()` ném `Error`.
- Spec service chạy qua adapter đặt ở `infrastructure/` (mục 9 ở trên): giữ assert tham số Prisma; tách thành spec adapter + spec service trên port giả là việc của giai đoạn test.
- `PresignedImageUploadResponseDto` ở `product/presentation/` (mục 7): task 44 gom các DTO dùng chung khác của product về cùng thư mục.
