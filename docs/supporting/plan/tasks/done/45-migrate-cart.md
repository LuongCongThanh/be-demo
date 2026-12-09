---
status: done
pr: #159
blocked-by:
  - 41-migrate-inventory
  - 44-migrate-catalog-product-option-pricing
---

# Chuyển module cart sang kiến trúc chung

## Yêu cầu

**Blocked by:** 41-migrate-inventory, 44-migrate-catalog-product-option-pricing

**What to build:** Chuyển module cart sang kiến trúc chung: đưa module về bộ khung chung theo ADR 0015, giữ nguyên hành vi.

**Quyết định nguồn:** [Bản đồ chuyển đổi cho từng module](../../../archive/README.md), [Chiến lược xử lý lỗi toàn src](../../../archive/README.md), [Hợp đồng transaction trong và giữa các module](../../../archive/README.md), [Ownership dữ liệu cho cart và checkout](../../../archive/README.md)

**Hình đích minh họa:** [cây toàn `src/modules`](../../../archive/README.md). Đây là minh họa; tên file chính xác chốt theo code lúc làm.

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

1. Cấu trúc: `cart/domain/cart.model.ts` (Cart, CartItem), port `cart/application/ports/cart.repository.ts` (bảng `carts`, `cart_items`), adapter `cart/infrastructure/prisma-cart.repository.ts` (giữ nguyên row lock theo ADR-0009: khoá `carts`, gộp giỏ khoá theo `id` tăng dần), `cart/application/cart.service.ts`, `cart/storefront/controllers/cart.controller.ts`, `cart/storefront/dto/`.
2. Bỏ import `#src/modules/catalog/pricing/domain/active-sale-prices.js`; đọc variant và giá qua `CatalogService.getPurchasableVariants()`, tồn kho qua `InventoryService.getAvailability()`. Không còn đọc bảng `product_variants`, `inventory` bằng Prisma.
3. `cart.service.ts` (239 dòng) tách để ≤ 200 (ví dụ tách phần gộp giỏ thành service riêng trong `application/`).
4. Giữ đúng message như `Variant is out of stock`, `Cart quantity is capped at ...` (dùng `ConflictError`).
5. Cart chưa có module nào gọi nên chưa cần class công khai; `CartModule` thôi export `CartService` nếu không ai dùng (kiểm bằng grep).

### Tiêu chí nghiệm thu chung

- [ ] `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` đều đạt.
- [ ] Swagger không đổi: `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không có khác biệt.
- [ ] Trong `src/modules/cart/`: chỉ file trong `infrastructure/` import `PrismaService`, `#src/generated/**` hay `@nestjs-cls/**`. Kiểm bằng `grep -rnE "PrismaService|#src/generated|@nestjs-cls" <thư mục module> | grep -v /infrastructure/` → rỗng.
- [ ] `domain/` và `application/` không import HTTP exception của `@nestjs/common`; chỉ ném lỗi từ `src/common/errors/`.
- [ ] Module được thêm vào danh sách module đã chuyển đổi của `scripts/generate-oxlint-boundaries.ts` (chạy lại script, `oxlint.json` cập nhật) và vào mục **Migrated modules** của `.claude/rules/module-architecture.md` (`cart`); chạy `npm run agents:check` đạt.
- [ ] Tài liệu mô tả cây/đường dẫn được cập nhật trong cùng PR (`docs/canonical/architecture/02-modules.md` §4, `docs/canonical/architecture/modules/*.md` liên quan, `src/**/README.md`); `grep` các đường dẫn cũ trong `docs/` và `src/**/README.md` → rỗng.
- [ ] File vừa tách khỏi danh sách tạm `max-lines` (nếu có) được xoá khỏi danh sách đó.
- [ ] `report.md` ghi: số file trước/sau, các khác biệt so với spec, bug phát hiện nhưng không sửa.

## Kết quả

### Report: task 45, chuyển module cart sang kiến trúc chung (`report.md`)

#### Số file trước và sau

| Module | Trước (spec) | Sau (spec) |
| ------ | ------------ | ---------- |
| `cart` | 5 (1)        | 10 (1)     |

`cart.service.ts` (239 dòng) được tách thành `application/` (`cart.service.ts` 116 dòng, `cart-merge.service.ts` 64, `cart-view.service.ts` 27, `ports/cart.repository.ts`), `domain/` (`cart.model.ts`, `cart-view.ts`), `infrastructure/prisma-cart.repository.ts` và `storefront/` (`controllers/cart.controller.ts`, `dto/cart.dto.ts`). Không file nào vượt 120 dòng. `cart.service.ts` ra khỏi `MAX_LINES_TEMPORARY_EXEMPT`. `CartModule` import `CatalogModule`, `InventoryModule`, `IdentityModule` và không còn export `CartService` (không module nào dùng).

#### Thay đổi hành vi có chủ đích (đã được người dùng duyệt)

**Thêm row lock cho giỏ (ADR-0009).** Code cũ không khoá gì: `mergeGuestCart` chỉ là một `$transaction` thường, các thao tác thêm/sửa/xoá dòng chạy ngoài giao dịch. Nay:

- Thêm, sửa số lượng, xoá dòng chạy trong `TransactionRunner.run()` và gọi `CartRepository.lockCarts([cartId])` (`SELECT ... FOR UPDATE` trên `carts`) trước khi đọc/ghi.
- Gộp giỏ khoá cả giỏ vãng lai và giỏ Khách hàng trong `lockCarts`, adapter khoá `ORDER BY id` (tăng dần), rồi đọc lại giỏ vãng lai để chắc chắn chưa bị gộp trong lúc chờ khoá (nếu đã gộp thì 404 `Guest cart not found`).
- Đọc giỏ (`GET`) không khoá. Response và message lỗi không đổi.

Ngoài mục này, hành vi giữ nguyên.

#### Khác biệt và diễn giải so với spec

1. **Hàm công khai mới của Catalog:** `CatalogService.getVariantSummaries(ids, { at? })` (port `findSummaries`, model `VariantSummary`) trả tên Sản phẩm, SKU, trạng thái Biến thể, giá gốc, Giá khuyến mãi đang chạy kể cả khi Biến thể/Sản phẩm đã ngừng bán. Lý do: `getPurchasableVariants` chỉ trả Biến thể ACTIVE của Sản phẩm ACTIVE nên giỏ sẽ làm mất dòng cũ khỏi response và tổng tiền. Nhờ hàm mới, response giỏ giữ nguyên, `addItem` vẫn chỉ kiểm tra Biến thể ACTIVE (404 `Active variant not found`), gộp giỏ vẫn cảnh báo `Variant unavailable` theo trạng thái Biến thể. `getPurchasableVariants` không được dùng trong cart.
2. **Đường dẫn import cũ** là `catalog/pricing/infrastructure/active-sale-prices.js` (spec ghi `domain/`); cart không còn import. `findActiveSalePrices` vẫn dùng trong catalog.
3. **Tồn kho** đọc qua `InventoryService.getAvailability` (`availableQuantity = max(0, quantity - reservedQuantity)`, công thức cũ).
4. **Service không nhận DTO:** `addGuestItem`/`addCustomerItem` nhận `variantId`, `quantity`; controller bóc DTO. Gộp giỏ nằm ở `CartMergeService`, controller gọi trực tiếp.
5. **Lỗi:** `ConflictException`/`NotFoundException` đổi sang `ConflictError`/`NotFoundError` cùng message. `view.byId` ném `NotFoundError('Cart not found')` nếu giỏ biến mất (trước là lỗi Prisma P2025, cũng 404).
6. **Test:** `cart.service.spec.ts` chuyển vào `application/`, giữ 3 test, thay mock Prisma bằng `FakeCartRepository` (kế thừa port) và bản giả `CatalogService`/`InventoryService`/`TransactionRunner`; lớp lỗi mong đợi đổi sang lỗi chung. Không thêm hay xoá test.

#### Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint`, `npm run lint:boundaries:check`, `npm run agents:check`, `npm test` đạt; `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/cart | grep -v /infrastructure/` rỗng; `domain/` và `application/` không dùng HTTP exception.
- `npm run test:e2e` chỉ chạy trên CI (DB cục bộ là DB dev).

#### Bug phát hiện, không sửa

- Cart chưa có test cho `CartMergeService`, `PrismaCartRepository` và `getVariantSummaries` (giai đoạn test được hoãn); thứ tự khoá và nhánh gộp giỏ đồng thời chưa được kiểm chứng bằng test.
- `getGuestCart` cập nhật `expiresAt` nhưng trả `expiresAt` cũ trong response (như trước).
- `docs/canonical/architecture/modules/cart.md` còn mô tả API/job (cookie, `PATCH /cart/items/:variantId`, job hết hạn) khác code thật; ngoài phạm vi refactor.

#### Kết quả review nhánh (mức high)

Đã sửa: sau khi khoá, thêm/sửa/xoá dòng và gộp giỏ đọc lại giỏ và từ chối (404 `Cart not found`) nếu không còn `ACTIVE` (giỏ có thể đã gộp hoặc thanh toán trong lúc chờ khoá); gộp giỏ so `guest.id` với giỏ đã khoá.

Không sửa (ghi lại): tạo giỏ Khách hàng trùng khi hai lần gộp đồng thời (`carts.user_id` không unique, có từ trước); `X-Cart-Session` của giỏ đã gộp gây P2002 → 500 (có từ trước); `expiresAt` cũ trong response `GET /cart` (có từ trước); response sửa dòng dựng sau commit chứ không trong khoá (như trước, không ảnh hưởng dữ liệu); `docs/canonical/architecture/modules/cart.md` còn bảng hàm export chưa có; chưa có test cho merge/lock (hoãn sang giai đoạn test).
