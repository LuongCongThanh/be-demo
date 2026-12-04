# Report: task 45, chuyển module cart sang kiến trúc chung

## Số file trước và sau

| Module | Trước (spec) | Sau (spec) |
| ------ | ------------ | ---------- |
| `cart` | 5 (1)        | 10 (1)     |

`cart.service.ts` (239 dòng) được tách thành `application/` (`cart.service.ts` 116 dòng, `cart-merge.service.ts` 64, `cart-view.service.ts` 27, `ports/cart.repository.ts`), `domain/` (`cart.model.ts`, `cart-view.ts`), `infrastructure/prisma-cart.repository.ts` và `storefront/` (`controllers/cart.controller.ts`, `dto/cart.dto.ts`). Không file nào vượt 120 dòng. `cart.service.ts` ra khỏi `MAX_LINES_TEMPORARY_EXEMPT`. `CartModule` import `CatalogModule`, `InventoryModule`, `IdentityModule` và không còn export `CartService` (không module nào dùng).

## Thay đổi hành vi có chủ đích (đã được người dùng duyệt)

**Thêm row lock cho giỏ (ADR-0009).** Code cũ không khoá gì: `mergeGuestCart` chỉ là một `$transaction` thường, các thao tác thêm/sửa/xoá dòng chạy ngoài giao dịch. Nay:

- Thêm, sửa số lượng, xoá dòng chạy trong `TransactionRunner.run()` và gọi `CartRepository.lockCarts([cartId])` (`SELECT ... FOR UPDATE` trên `carts`) trước khi đọc/ghi.
- Gộp giỏ khoá cả giỏ vãng lai và giỏ Khách hàng trong `lockCarts`, adapter khoá `ORDER BY id` (tăng dần), rồi đọc lại giỏ vãng lai để chắc chắn chưa bị gộp trong lúc chờ khoá (nếu đã gộp thì 404 `Guest cart not found`).
- Đọc giỏ (`GET`) không khoá. Response và message lỗi không đổi.

Ngoài mục này, hành vi giữ nguyên.

## Khác biệt và diễn giải so với spec

1. **Hàm công khai mới của Catalog:** `CatalogService.getVariantSummaries(ids, { at? })` (port `findSummaries`, model `VariantSummary`) trả tên Sản phẩm, SKU, trạng thái Biến thể, giá gốc, Giá khuyến mãi đang chạy kể cả khi Biến thể/Sản phẩm đã ngừng bán. Lý do: `getPurchasableVariants` chỉ trả Biến thể ACTIVE của Sản phẩm ACTIVE nên giỏ sẽ làm mất dòng cũ khỏi response và tổng tiền. Nhờ hàm mới, response giỏ giữ nguyên, `addItem` vẫn chỉ kiểm tra Biến thể ACTIVE (404 `Active variant not found`), gộp giỏ vẫn cảnh báo `Variant unavailable` theo trạng thái Biến thể. `getPurchasableVariants` không được dùng trong cart.
2. **Đường dẫn import cũ** là `catalog/pricing/infrastructure/active-sale-prices.js` (spec ghi `domain/`); cart không còn import. `findActiveSalePrices` vẫn dùng trong catalog.
3. **Tồn kho** đọc qua `InventoryService.getAvailability` (`availableQuantity = max(0, quantity - reservedQuantity)`, công thức cũ).
4. **Service không nhận DTO:** `addGuestItem`/`addCustomerItem` nhận `variantId`, `quantity`; controller bóc DTO. Gộp giỏ nằm ở `CartMergeService`, controller gọi trực tiếp.
5. **Lỗi:** `ConflictException`/`NotFoundException` đổi sang `ConflictError`/`NotFoundError` cùng message. `view.byId` ném `NotFoundError('Cart not found')` nếu giỏ biến mất (trước là lỗi Prisma P2025, cũng 404).
6. **Test:** `cart.service.spec.ts` chuyển vào `application/`, giữ 3 test, thay mock Prisma bằng `FakeCartRepository` (kế thừa port) và bản giả `CatalogService`/`InventoryService`/`TransactionRunner`; lớp lỗi mong đợi đổi sang lỗi chung. Không thêm hay xoá test.

## Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint`, `npm run lint:boundaries:check`, `npm run agents:check`, `npm test` đạt; `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/cart | grep -v /infrastructure/` rỗng; `domain/` và `application/` không dùng HTTP exception.
- `npm run test:e2e` chỉ chạy trên CI (DB cục bộ là DB dev).

## Bug phát hiện, không sửa

- Cart chưa có test cho `CartMergeService`, `PrismaCartRepository` và `getVariantSummaries` (giai đoạn test được hoãn); thứ tự khoá và nhánh gộp giỏ đồng thời chưa được kiểm chứng bằng test.
- `getGuestCart` cập nhật `expiresAt` nhưng trả `expiresAt` cũ trong response (như trước).
- `docs/canonical/architecture/modules/cart.md` còn mô tả API/job (cookie, `PATCH /cart/items/:variantId`, job hết hạn) khác code thật; ngoài phạm vi refactor.

## Kết quả review nhánh (mức high)

Đã sửa: sau khi khoá, thêm/sửa/xoá dòng và gộp giỏ đọc lại giỏ và từ chối (404 `Cart not found`) nếu không còn `ACTIVE` (giỏ có thể đã gộp hoặc thanh toán trong lúc chờ khoá); gộp giỏ so `guest.id` với giỏ đã khoá.

Không sửa (ghi lại): tạo giỏ Khách hàng trùng khi hai lần gộp đồng thời (`carts.user_id` không unique, có từ trước); `X-Cart-Session` của giỏ đã gộp gây P2002 → 500 (có từ trước); `expiresAt` cũ trong response `GET /cart` (có từ trước); response sửa dòng dựng sau commit chứ không trong khoá (như trước, không ảnh hưởng dữ liệu); `docs/canonical/architecture/modules/cart.md` còn bảng hàm export chưa có; chưa có test cho merge/lock (hoãn sang giai đoạn test).
