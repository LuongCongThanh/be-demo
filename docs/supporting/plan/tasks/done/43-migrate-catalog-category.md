---
status: done
pr: #153
blocked-by:
  - 40-lint-boundary-generator
---

# Chuyển feature catalog/category sang kiến trúc chung

## Yêu cầu

**Blocked by:** 40-lint-boundary-generator

**What to build:** Chuyển feature catalog/category sang kiến trúc chung: đưa module về bộ khung chung theo ADR 0015, giữ nguyên hành vi.

**Quyết định nguồn:** [Bản đồ chuyển đổi cho từng module](../../../archive/README.md), [Chiến lược xử lý lỗi toàn src](../../../archive/README.md), [Hợp đồng transaction trong và giữa các module](../../../archive/README.md)

**Hình đích minh họa:** [cây toàn `src/modules`](../../../archive/README.md), [cây `catalog`](../../../archive/README.md). Đây là minh họa; tên file chính xác chốt theo code lúc làm.

### Đọc trước khi làm (bắt buộc với mọi agent: Claude Code, Codex, Copilot)

1. Rule kiến trúc: [`.claude/rules/module-architecture.md`](../../../../../.claude/rules/module-architecture.md) và quyết định [ADR 0015](../../../../canonical/adr/0015-one-layered-architecture-for-every-module.md).
2. Map quyết định: [Chuẩn kiến trúc thống nhất cho toàn `src/modules`](../../../archive/README.md) và các ticket được link trong spec này. Ticket là nguồn quyết định; spec này không được mâu thuẫn với ticket.
3. **Đối chiếu code hiện tại trước khi sửa.** Nếu code khác với mô tả trong spec (file đã đổi tên, đã có người làm một phần...), dừng lại và hỏi người dùng, không tự suy diễn.
4. Quy trình Git của repo: branch từ `dev`, Conventional Commit, PR vào `dev`, squash merge. **Không** ghi attribution AI/agent trong commit hay PR.

### Ràng buộc chung (refactor thuần, không đổi hành vi)

- **Không đổi** route, HTTP method, status code, response shape, message lỗi, Swagger. Không đổi schema Prisma hay migration.
- Không trộn sửa bug hay tính năng mới vào PR này. Thấy bug thì ghi vào `report.md`, không sửa.
- Mỗi file ≤ 200 dòng (không tính dòng trống, comment), mục tiêu ~150. Vượt thì tách theo trách nhiệm.
- Không tạo thư mục rỗng; không tạo interface/port/mapper khi không có nhu cầu thật.
- Không dùng barrel `index.ts`; import bằng alias `#src/...js`, không import tương đối.
- Test: E2E giữ nguyên và phải xanh. Unit test hỏng vì service không còn dùng `PrismaService` thì **sửa tối thiểu**: thay mock Prisma bằng repository giả (object cài đặt abstract class port). Không viết test mới (test phase làm sau), không xoá/skip test.

### Việc cần làm

1. Gom `admin/application/*` và `storefront/application/*` (và `application/shared/*`) về `category/application/` (không lặp `application/` trong bề mặt; bỏ `application/shared/`). `admin/` và `storefront/` chỉ còn `controllers/`, `dto/`, `mappers/`.
2. Đổi 6 token `Symbol` + `interface` + `@Inject(TOKEN)` sang `abstract class` làm token; bind bằng `useExisting` trong `category-core.module.ts`. Giữ tách Core/Admin/Storefront Nest module.
3. Bỏ cách `transaction(work: (tx: CategoryPersistenceOperations) => ...)` trong port; adapter dùng `txHost.tx`, service dùng `TransactionRunner.run()`. Giữ nguyên thứ tự thao tác và điều kiện revision/generation của translation.
4. Port `CategoryImageStorage`: nếu chỉ bọc lại Cloudinary thì bỏ, dùng port Storage dùng chung (`src/infrastructure/storage/storage.port.ts`); nếu có hành vi riêng thật (slot key...) thì giữ phần riêng đó trong `domain/` hoặc một adapter mỏng gọi port chung. Ghi lý do vào `report.md`.
5. Xoá `presentation/category-error-mapping.interceptor.ts` (+ spec) và chỗ đăng ký; `domain/errors/category-errors.ts` kế thừa lỗi chung (`CategoryNotFoundError extends NotFoundError`, `CategorySlugConflictError extends ConflictError`, ...). Service đang ném `NotFoundException`/`BadRequestException` (`storefront/.../category.service.ts`, `admin/.../admin-category-image.service.ts`, `application/shared/localization/category-language.service.ts`) đổi sang lỗi chung, giữ message.
6. Hai adapter `prisma-category.repository.ts` (275 dòng) và `prisma-category-translation.persistence.ts` (261 dòng) và `admin-category.service.ts` (214 dòng) tách để ≤ 200 dòng.
7. Chuyển `application/shared/localization/category-language-race.spec.ts` (thực chất là integration test dùng adapter Prisma) sang cạnh adapter trong `infrastructure/` hoặc vào `test/`; giữ nguyên nội dung kiểm tra.
8. Cập nhật `docs/canonical/architecture/modules/catalog.md` và `src/modules/catalog/README.md`.

### Tiêu chí nghiệm thu chung

- [ ] `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` đều đạt.
- [ ] Swagger không đổi: `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không có khác biệt.
- [ ] Trong `src/modules/catalog/category/`: chỉ file trong `infrastructure/` import `PrismaService`, `#src/generated/**` hay `@nestjs-cls/**`. Kiểm bằng `grep -rnE "PrismaService|#src/generated|@nestjs-cls" <thư mục module> | grep -v /infrastructure/` → rỗng.
- [ ] `domain/` và `application/` không import HTTP exception của `@nestjs/common`; chỉ ném lỗi từ `src/common/errors/`.
- [ ] Module được thêm vào danh sách module đã chuyển đổi của `scripts/generate-oxlint-boundaries.ts` (chạy lại script, `oxlint.json` cập nhật) và vào mục **Migrated modules** của `.claude/rules/module-architecture.md` (`catalog/category`); chạy `npm run agents:check` đạt.
- [ ] Tài liệu mô tả cây/đường dẫn được cập nhật trong cùng PR (`docs/canonical/architecture/02-modules.md` §4, `docs/canonical/architecture/modules/*.md` liên quan, `src/**/README.md`); `grep` các đường dẫn cũ trong `docs/` và `src/**/README.md` → rỗng.
- [ ] File vừa tách khỏi danh sách tạm `max-lines` (nếu có) được xoá khỏi danh sách đó.
- [ ] `report.md` ghi: số file trước/sau, các khác biệt so với spec, bug phát hiện nhưng không sửa.

## Kết quả

### Report: task 43, chuyển feature catalog/category sang kiến trúc chung (`report.md`)

#### Số file trước và sau

- Trước: 61 file `.ts` trong `src/modules/catalog/category/` (13 spec). Hai adapter vượt giới hạn và nằm trong `MAX_LINES_TEMPORARY_EXEMPT`: `prisma-category.repository.ts` (233 dòng tính), `prisma-category-translation.persistence.ts` (235 dòng tính).
- Sau: 60 file `.ts` (12 spec). Lớn nhất: `application/admin-category.service.ts` 180 dòng tính, `infrastructure/prisma-category-translation.repository.ts` 143, `infrastructure/prisma-category.repository.ts` 138. Không file Category nào còn trong `MAX_LINES_TEMPORARY_EXEMPT`.
- Cây sau: `domain/` (giữ), `application/` (6 service + `ports/` 5 abstract class), `infrastructure/` (4 adapter Prisma, translation client, `category-prisma-selects.ts`, `testing/`), `admin/` và `storefront/` chỉ còn `controllers/`, `dto/`, `mappers/`, cùng 4 Nest module (Core/Admin/Storefront/Category) giữ nguyên.

#### Khác biệt và diễn giải so với spec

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

#### Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (0 lỗi; chỉ còn cảnh báo cũ ở `cart.service.ts`, `email-throttler.guard.ts`), `npm run lint:boundaries:check`, `npm run agents:check`: đạt.
- `npm test`: 50 file, 403 test đạt.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/catalog/category | grep -v /infrastructure/` rỗng; `domain/` và `application/` không import HTTP exception.
- `npm run test:e2e` không chạy cục bộ (DB cục bộ là DB dev, e2e ghi dữ liệu và đổi trạng thái locale toàn cục); CI chạy đủ trên PostgreSQL riêng.

#### Bug phát hiện, không sửa

- `AdminCategoryService.update` không đổi `parentId` đọc rồi ghi ngoài giao dịch; sửa đồng thời vẫn được chặn nhờ điều kiện `sourceVersion` + revision bản Anh trong câu `UPDATE` (trả 409), nên chỉ ghi nhận.
- `CategoryLanguageService.setEnabled` chạy `Promise.all` nhiều truy vấn trên cùng một client giao dịch; Prisma tuần tự hoá chúng nên đúng, nhưng không song song thật.

#### Sửa theo code review

##### Đã sửa

- Generator kiểm mục `MIGRATED_MODULES`: `<module>/<feature>` phải là feature có trong `MODULE_FEATURES`, và không được liệt kê cùng lúc `catalog` với `catalog/category` (override cấp module đứng sau sẽ thay luật tầng của feature mà không báo lỗi). Task 44 phải thay mục, không thêm.
- `infrastructure/category-prisma-selects.ts` có kiểm tra lúc biên dịch: tập giá trị `CategoryTranslationStatus` của domain phải bằng enum Prisma, để thêm giá trị vào schema mà quên domain thì `tsc` báo lỗi thay vì Swagger lặng lẽ thiếu giá trị.

##### Ghi nhận, không sửa

- Khoá là method riêng trên port (`acquireCategoryTreeWriteLock`, `acquireCategoryLanguageWriteLock`, `lockCategoryForTranslationEdit`) thay vì `{ lockForUpdate: true }`: hai khoá đầu là khoá advisory không gắn với một lần đọc, khoá thứ ba là `SELECT ... FOR UPDATE` trả `sourceVersion`, giữ đúng thứ tự khoá cũ. Gọi ngoài `run()` ném `Error`.
- Spec service chạy qua adapter đặt ở `infrastructure/` (mục 9 ở trên): giữ assert tham số Prisma; tách thành spec adapter + spec service trên port giả là việc của giai đoạn test.
- `PresignedImageUploadResponseDto` ở `product/presentation/` (mục 7): task 44 gom các DTO dùng chung khác của product về cùng thư mục.
