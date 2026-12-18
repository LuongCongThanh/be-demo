---
status: done
pr: #320
blocked-by: []
---

# Dọn tầng và trùng lặp trong feature Product của Catalog

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Review sau PR #318 ([Ticket 80](80-product-offerings-publish-rule.md)) thấy feature `src/modules/catalog/product/` lệch [module-architecture-conventions.md](../../../../canonical/conventions/module-architecture-conventions.md) ở vài chỗ và lặp một đoạn kiểm điều kiện đăng bán. Đây là việc `chore`: không đổi hành vi, không đổi Contract.

**Phạm vi.**

- [x] **Service trả DTO.** `AdminProductService` (`services/admin-product.service.ts`) và `ProductService` (`services/product.service.ts`) import `ProductResponseDto` và trả kết quả của `toProductResponse` (`api/mappers/product-offering.mapper.ts`). §3 của convention: `services/` không import hay trả về DTO/Presentation mapper; controller gọi mapper. Có từ trước Ticket 80 và cùng loại: `toImageResponse`, `toVariantResponse` trong hai service trên, `AdminProductVariantService` (`services/admin-product-variant.service.ts`) và `AdminProductImageService` (`services/admin-product-image.service.ts`). Service trả Application Result (kiểu thuần), controller ở `admin/`, `storefront/` gọi mapper.
- [x] **`ready-to-wear-stats.util.ts` đặt sai chỗ.** `services/ready-to-wear-stats.util.ts` là `*.util.ts` nằm ngoài `utils/` (§2, [ADR 0029](../../../../canonical/adr/0029-module-helper-files-grouped-by-kind.md)) và import kiểu `ReadyToWearStats` từ `api/mappers/product-offering.mapper.ts`. Hàm gọi `InventoryService.getAvailability` (có I/O) nên là logic service, không phải util; chuyển vào service (hoặc một service nhỏ trong `services/`), đưa `ReadyToWearStats` vào `models/`. Chuyển sang `utils/` không được vì `utils/` không import `api/` và không nên có I/O.
- [x] **Siết `scripts/check-conventions.ts`.** `checkFileNames` cho `services/` nhận hậu tố `.util.ts` (`[/\/(?:services)\//, /\.(?:service|util|spec)\.ts$/]`), nên công cụ không bắt được lỗi trên. Bỏ `util` khỏi danh sách đó và thêm test cho luật. Hiện chỉ file trên vi phạm; `controllers/` cũng nhận `.util.ts`, rà luôn khi sửa.
- [x] **Gom kiểm điều kiện đăng bán.** Đoạn "đếm Biến thể `active` khi bật Hàng có sẵn rồi kiểm" (`x.readyToWearEnabled ? await this.products.countActiveVariants(id) : 0` rồi `isPublishable`/`assertPublishable`) lặp ở `admin-product.service.ts` (`mustCheckPublishState`, `assertPublishState`) và `admin-product-variant.service.ts` (`assertStillPublishable`). Gom về một chỗ.
- [x] **Kiểu input.** `CreateProductInput`, `UpdateProductInput` (`admin-product.service.ts`) liệt kê tay `'readyToWearEnabled' | 'bespokeEnabled' | 'bespokePriceFrom'` trong `Omit`; dùng `keyof OfferingColumns`.
- [x] **Tên file.** `models/product-offering-input.rules.ts` chỉ có kiểu `OfferingColumns`, `OfferingsInput` và hàm đổi input sang cột `toOfferingColumns`, không chứa luật nào; đổi tên cho đúng (cùng spec của nó).
- [x] **Export thừa.** `toBespoke` trong `api/mappers/product-offering.mapper.ts` được export nhưng chỉ dùng trong chính file đó; bỏ `export`.
- [x] **Khoá dòng.** Ticket 80 thêm thứ tự khoá mới: dòng `products` rồi khoá cây Danh mục (advisory lock của [ADR 0033](../../../../canonical/adr/0033-category-leaf-only-enforced-with-tree-lock.md); `AdminProductService.update` gọi `lockProduct` rồi `CategoryService.lockLeafForAssignment`), dòng `products` rồi dòng `product_variants` (`AdminProductVariantService.updateVariant` gọi `lockProduct` rồi `lockVariant`). [04-data-flows.md](../../../../canonical/architecture/04-data-flows.md) chưa ghi hai thứ tự này. `ProductRepository` dùng hàm riêng `lockProduct`, `lockVariant` thay cho `{ lockForUpdate: true }` mà 04-data-flows.md và §6 của convention quy định. Ghi thứ tự khoá vào 04-data-flows.md; đổi sang `{ lockForUpdate: true }` hoặc ghi lý do giữ.

**Câu hỏi mở (người quyết định, không tự chọn khi làm).** Ngoại lệ Q7 (Sản phẩm `ACTIVE` cũ đã thiếu điều kiện vẫn sửa được nếu lần sửa không làm mất điều kiện) chỉ áp ở `PATCH` Sản phẩm (`mustCheckPublishState`). Archive Biến thể (`assertStillPublishable`) và xoá ảnh (`AdminProductImageService.remove`) luôn kiểm khi Sản phẩm `ACTIVE`, nên với Sản phẩm cũ đã thiếu điều kiện, hai thao tác này bị 400 dù không làm nó tệ hơn. Chọn một chính sách cho cả ba thao tác; nếu chọn đổi hành vi thì đó là việc riêng, không thuộc Ticket `chore` này.

**Chỉ ghi nhận, không sửa.** Lệnh cuối của migration `20261218100000_product_offerings` (`UPDATE "products" SET "ready_to_wear_enabled" = true, "bespoke_enabled" = false;`) ghi lại mọi dòng dù trùng giá trị mặc định của cột. Migration đã phát hành thì không sửa.

**Ngoài phạm vi.** Đổi hành vi API, response hay Contract; chính sách Q7 ở trên; phần danh sách Storefront ([Ticket 122](../todo/122-storefront-offering-listing.md)).

**Tiêu chí hoàn tất.**

- [x] Không đổi hành vi: mọi test hiện có đạt, không sửa assertion; `docs/openapi/openapi.json` không đổi.
- [x] `npm run conventions:check` và `npm run lint:boundaries:check` đạt, kể cả luật đã siết ở `scripts/check-conventions.ts`.
- [x] `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

- **PR:** #320.
- **Thay đổi:** Đã tách Product application result khỏi response mapping, gom stats/publish-state đúng lớp, siết naming và chuẩn hóa thứ tự lock.
- **Xác minh:** Full verify gate 13/13; unit 723/723; Catalog E2E 97/97; full E2E 468 passed, 6 pending, 0 failed.
- **API và dữ liệu:** Không đổi API/response hoặc schema; không có migration mới.
- **Bằng chứng:** [Report](../../../../../.delivery/tickets/123-catalog-product-layering-cleanup/123-catalog-product-layering-cleanup-report.md) · [Evidence index](../../../../../.delivery/evidence/123-catalog-product-layering-cleanup/INDEX.md).
