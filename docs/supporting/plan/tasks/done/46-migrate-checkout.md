---
status: done
pr: #155
blocked-by:
  - 41-migrate-inventory
  - 42-migrate-voucher
  - 44-migrate-catalog-product-option-pricing
---

# Chuyển module checkout sang kiến trúc chung

## Yêu cầu

**Blocked by:** 41-migrate-inventory, 42-migrate-voucher, 44-migrate-catalog-product-option-pricing

**What to build:** Chuyển module checkout sang kiến trúc chung: đưa module về bộ khung chung theo ADR 0015, giữ nguyên hành vi.

**Quyết định nguồn:** [Bản đồ chuyển đổi cho từng module](../../../archive/README.md), [Chiến lược xử lý lỗi toàn src](../../../archive/README.md), [Hợp đồng transaction trong và giữa các module](../../../archive/README.md), [Ownership dữ liệu cho cart và checkout](../../../archive/README.md), [Cách tách checkout](../../../archive/README.md)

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

1. Tách `checkout.service.ts` (537 dòng) theo [Cách tách checkout]:
   - `domain/checkout-pricing.ts` (giữ) + hàm thuần chuyển từ service: tính tổng, `buildOrderItems` (chia giảm giá theo dòng), `newOrderNumber`, `normalizeInput`, fingerprint. `domain/checkout.model.ts` (CheckoutQuote, Order, CheckoutLine).
   - `application/checkout-calculator.service.ts`: thay `calculateCheckout`/`findVoucher`; lấy dữ liệu từ `CatalogService`, `InventoryService`, `VoucherService` rồi gọi hàm thuần. Nhận tham số chỉ bước (Tính thử hay đặt đơn) để **giữ đúng loại lỗi hiện tại**: Tính thử trả 400/404, đặt đơn trả 409 cho cùng tình huống, message giữ nguyên.
   - `application/checkout-quote.service.ts`: Tính thử.
   - `application/place-cod-order.service.ts`: đặt đơn COD trong `TransactionRunner.run()`.
   - Port `checkout-quote.repository.ts` (quote, khoá dòng quote `FOR UPDATE`), `order.repository.ts` (tạo order + order items, tìm theo `quoteId`); adapter tương ứng.
   - `storefront/controllers/`, `storefront/dto/`, `storefront/mappers/checkout-response.mapper.ts` (`toQuoteResponse`, `toOrderResponse`), `storefront/guards/optional-customer-auth.guard.ts` (từ `security/`).
2. **Không còn đụng bảng module khác:** trừ tồn + tạo hàng chờ xuất qua `InventoryService.commitStockForOrder`; kiểm voucher qua `VoucherService.evaluate`; ghi nhận voucher qua `VoucherService.recordUsage`; variant/giá qua `CatalogService.getPurchasableVariants`.
3. **Thứ tự khoá giữ nguyên** trong giao dịch đặt đơn: quote → variant (`lockForUpdate`) → tồn kho (`lockForUpdate`) → voucher (`lockForUpdate`), mỗi loại theo id tăng dần.
4. **Idempotency** dùng port `IdempotencyStore` (task 39): `find` trước giao dịch; `start` đầu giao dịch (trả `boolean`: `false` = khoá đã có, không ném P2002 nên giao dịch còn dùng được; khi đó `find` để replay hoặc 409); `complete(…, 201, response)` cuối giao dịch; xử lý trùng khoá unique và replay y hệt hiện tại (khác body → 409 `Idempotency-Key was already used with a different request body`; đang xử lý → 409; quote đã dùng → 409 `Checkout quote has already been used`).
5. So khớp Tính thử theo ADR-0013 giữ nguyên (fingerprint khác → 409 `Price, stock, voucher, or shipping changed; request a new quote`).
6. Đổi exception trong domain/application sang lỗi chung; guard vẫn dùng exception NestJS.
7. Cập nhật `docs/canonical/architecture/modules/ordering.md` nếu mô tả checkout.

### Tiêu chí nghiệm thu chung

- [ ] `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` đều đạt.
- [ ] Swagger không đổi: `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json` không có khác biệt.
- [ ] Trong `src/modules/checkout/`: chỉ file trong `infrastructure/` import `PrismaService`, `#src/generated/**` hay `@nestjs-cls/**`. Kiểm bằng `grep -rnE "PrismaService|#src/generated|@nestjs-cls" <thư mục module> | grep -v /infrastructure/` → rỗng.
- [ ] `domain/` và `application/` không import HTTP exception của `@nestjs/common`; chỉ ném lỗi từ `src/common/errors/`.
- [ ] Module được thêm vào danh sách module đã chuyển đổi của `scripts/generate-oxlint-boundaries.ts` (chạy lại script, `oxlint.json` cập nhật) và vào mục **Migrated modules** của `.claude/rules/module-architecture.md` (`checkout`); chạy `npm run agents:check` đạt.
- [ ] Tài liệu mô tả cây/đường dẫn được cập nhật trong cùng PR (`docs/canonical/architecture/02-modules.md` §4, `docs/canonical/architecture/modules/*.md` liên quan, `src/**/README.md`); `grep` các đường dẫn cũ trong `docs/` và `src/**/README.md` → rỗng.
- [ ] File vừa tách khỏi danh sách tạm `max-lines` (nếu có) được xoá khỏi danh sách đó.
- [ ] `report.md` ghi: số file trước/sau, các khác biệt so với spec, bug phát hiện nhưng không sửa.

## Kết quả

### Report: task 46, chuyển module checkout sang kiến trúc chung (`report.md`)

#### Số file trước và sau

| Module     | Trước (spec) | Sau (spec) |
| ---------- | ------------ | ---------- |
| `checkout` | 11 (2)       | 21 (2)     |

`checkout.service.ts` (537 dòng) được tách thành `domain/` (`checkout.model.ts`, `checkout-input.ts`, `checkout-pricing.ts` giữ nguyên), `application/` (`checkout-calculator.service.ts`, `checkout-quote.service.ts`, `place-cod-order.service.ts`, `ports/checkout-quote.repository.ts`, `ports/order.repository.ts`), `infrastructure/` (`prisma-checkout-quote.repository.ts`, `prisma-order.repository.ts`, `checkout-prisma.ts`) và `storefront/` (`controllers/`, `dto/`, `mappers/checkout-response.mapper.ts`, `guards/optional-customer-auth.guard.ts`). File lớn nhất: `domain/checkout.model.ts` 137 dòng thô, `place-cod-order.service.ts` 123, `checkout-calculator.service.ts` 120. `checkout.service.ts` ra khỏi `MAX_LINES_TEMPORARY_EXEMPT`.

#### Khác biệt và diễn giải so với spec

1. **Hàm thuần:** `normalizeInput`, `normalizeIdempotencyKey`, `safeAmount`, `newOrderNumber`, `buildOrderItems` nằm ở `domain/checkout-input.ts` thay vì gộp vào `checkout-pricing.ts`, để file tính giá chỉ còn công thức tiền và dấu vân tay.
2. **Thứ tự trong giao dịch đặt đơn:** trước đây trừ tồn rồi mới tạo Order; nay tạo Order trước rồi gọi `InventoryService.commitStockForOrder(order.id, lines)`, vì hàng chờ xuất cần `orderId`. Vẫn cùng một giao dịch, cùng lỗi 409 `Insufficient stock for variant <id>` và rollback toàn bộ, nên hành vi quan sát được không đổi. Thứ tự khoá giữ nguyên: Tính thử → `product_variants` (`ORDER BY id`) → `inventory` (`ORDER BY variant_id`) → Voucher (theo `code`).
3. **Idempotency:** dùng `IdempotencyStore` (task 39). `start` trả `false` khi một request cùng key đã commit trong lúc chờ: service `find` rồi replay hoặc 409 ngay trong giao dịch, thay cho việc bắt P2002 bên ngoài giao dịch. Message giữ nguyên.
4. **Tính thử đã dùng (khác key, cùng quote):** `PrismaOrderRepository.create` đổi lỗi unique `orders_quote_id_key` thành `ConflictError('Checkout quote has already been used')`. Qua driver adapter, P2002 không có `meta.target`, nên thêm `violatedUniqueIndex` vào `src/infrastructure/database/prisma-error.util.ts` (đọc `meta.driverAdapterError.cause.constraint.index`).
5. **Loại lỗi theo bước:** `CheckoutCalculatorService.calculate(input, userId, now, 'quote' | 'placement')`. `VoucherService.evaluate` luôn ném `InvalidInputError`; lúc đặt đơn calculator đổi hai lỗi điều kiện Voucher (message bắt đầu bằng `Voucher "`) sang `ConflictError` cùng message, còn lỗi số tiền vượt phạm vi giữ 400 như trước.
6. **Enum cho DTO/Swagger:** `OrderStatus`, `PaymentMethod` là const trong `domain/checkout.model.ts`; `infrastructure/checkout-prisma.ts` kiểm lúc biên dịch rằng tập giá trị khớp enum Prisma (cách làm như task 44). `openapi.json` không đổi.
7. **Service không trả DTO:** `CheckoutQuoteService.quote` trả `CheckoutQuoteResult`, `PlaceCodOrderService.placeCod` trả `OrderConfirmation` (domain, tiền dạng number; cũng là JSON lưu để replay). Controller gọi `toQuoteResponse`/`toOrderResponse` trong `storefront/mappers/`, nên `application/` không import gì từ `storefront/`. `CheckoutRequest` là alias của `CheckoutInput` (cùng trường, chưa chuẩn hoá) để hai kiểu không lệch nhau.
8. **Khoá idempotency biến mất** giữa `start` (trả `false`) và `find`: ném `ConflictError('A request with this Idempotency-Key is still processing')` thay vì lỗi 500; trước đây trường hợp này rơi về P2002 → 409 của filter.
9. **Test:** `services/storefront/checkout.service.spec.ts` chuyển thành `application/checkout.spec.ts` (không còn `CheckoutService`), giữ 6 test cũ, đổi tối thiểu: dựng ba service với bản giả của `CatalogService`, `InventoryService`, `VoucherService`, hai repository, `IdempotencyStore` và `TransactionRunner`, đổi lớp lỗi mong đợi sang lỗi chung. Không thêm hay xoá test; toàn bộ 403 test đạt như trước.

#### Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (0 lỗi, chỉ cảnh báo có sẵn), `npm run lint:boundaries` (checkout có trong `MIGRATED_MODULES`), `npm run agents:check`: đạt.
- `npm test`: 50 file, 403 test đạt.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/checkout | grep -v /infrastructure/` rỗng; `domain/` và `application/` không dùng HTTP exception.
- `npm run test:e2e` chỉ chạy trên CI (DB cục bộ là DB dev).

#### Bug phát hiện, không sửa

- **Bug có sẵn — thứ tự khoá Giá khuyến mãi** (đã ghi ở task 44): `PrismaSalePriceRepository.lockVariants` khoá `product_variants` không có `ORDER BY id`, còn đặt đơn khoá theo id tăng dần; tạo/sửa Giá khuyến mãi trên nhiều Biến thể cùng lúc với đặt đơn có thể deadlock. Đề xuất ticket sửa riêng.
- Đặt đơn chưa ghi `inventory_movements` khi trừ tồn (task 51 đã có).
- Lỗi P2002 khác ngoài `orders_quote_id_key` trong giao dịch đặt đơn (ví dụ trùng `order_number` ngẫu nhiên) rơi xuống `AllExceptionsFilter` như trước; chưa retry sinh mã đơn mới.
- Chưa có test cho `CheckoutCalculatorService` theo bước, hai adapter mới và nhánh replay khi `start` trả `false` (giai đoạn test được hoãn).

#### Code review

Review nhánh mức high: không thấy hồi quy hành vi so với `checkout.service.ts` cũ (thứ tự khoá, 400/404 so với 409, đầu vào dấu vân tay, replay idempotency, hình dạng response). Đã sửa trong PR: service trả DTO/gọi mapper của `storefront/` (mục 7), lỗi 500 khi khoá idempotency biến mất (mục 8), `CheckoutRequest` trùng `CheckoutInput`, tên file spec. Ghi nhận, không sửa:

- Lúc đặt đơn, calculator đổi lỗi Voucher sang 409 bằng cách so tiền tố message `Voucher "`. Message là hợp đồng đã ghi trong `VoucherService.evaluate`; đổi wording ở voucher sẽ làm lỗi thành 400. Nên có lớp lỗi hoặc mã lý do riêng ở voucher (đổi API module voucher, ngoài phạm vi refactor).
- **Có sẵn:** hai request khác `Idempotency-Key` cùng đặt một Tính thử: request sau chờ khoá Tính thử, rồi nhận 409 `Price, stock, voucher, or shipping changed; request a new quote` (tồn kho đã đổi) chứ không phải `Checkout quote has already been used`; nhánh unique `orders_quote_id_key` trong adapter chỉ là lưới an toàn. Hành vi y như trước.
- Rule lint chưa chặn `application/**` import `storefront/**`/`admin/**`; đề xuất thêm vào generator ở task 49.
