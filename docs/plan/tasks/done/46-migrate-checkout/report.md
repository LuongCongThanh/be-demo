# Report: task 46, chuyển module checkout sang kiến trúc chung

## Số file trước và sau

| Module     | Trước (spec) | Sau (spec) |
| ---------- | ------------ | ---------- |
| `checkout` | 11 (2)       | 21 (2)     |

`checkout.service.ts` (537 dòng) được tách thành `domain/` (`checkout.model.ts`, `checkout-input.ts`, `checkout-pricing.ts` giữ nguyên), `application/` (`checkout-calculator.service.ts`, `checkout-quote.service.ts`, `place-cod-order.service.ts`, `ports/checkout-quote.repository.ts`, `ports/order.repository.ts`), `infrastructure/` (`prisma-checkout-quote.repository.ts`, `prisma-order.repository.ts`, `checkout-prisma.ts`) và `storefront/` (`controllers/`, `dto/`, `mappers/checkout-response.mapper.ts`, `guards/optional-customer-auth.guard.ts`). File lớn nhất: `domain/checkout.model.ts` 137 dòng thô, `place-cod-order.service.ts` 123, `checkout-calculator.service.ts` 120. `checkout.service.ts` ra khỏi `MAX_LINES_TEMPORARY_EXEMPT`.

## Khác biệt và diễn giải so với spec

1. **Hàm thuần:** `normalizeInput`, `normalizeIdempotencyKey`, `safeAmount`, `newOrderNumber`, `buildOrderItems` nằm ở `domain/checkout-input.ts` thay vì gộp vào `checkout-pricing.ts`, để file tính giá chỉ còn công thức tiền và dấu vân tay.
2. **Thứ tự trong giao dịch đặt đơn:** trước đây trừ tồn rồi mới tạo Order; nay tạo Order trước rồi gọi `InventoryService.commitStockForOrder(order.id, lines)`, vì hàng chờ xuất cần `orderId`. Vẫn cùng một giao dịch, cùng lỗi 409 `Insufficient stock for variant <id>` và rollback toàn bộ, nên hành vi quan sát được không đổi. Thứ tự khoá giữ nguyên: Tính thử → `product_variants` (`ORDER BY id`) → `inventory` (`ORDER BY variant_id`) → Voucher (theo `code`).
3. **Idempotency:** dùng `IdempotencyStore` (task 39). `start` trả `false` khi một request cùng key đã commit trong lúc chờ: service `find` rồi replay hoặc 409 ngay trong giao dịch, thay cho việc bắt P2002 bên ngoài giao dịch. Message giữ nguyên.
4. **Tính thử đã dùng (khác key, cùng quote):** `PrismaOrderRepository.create` đổi lỗi unique `orders_quote_id_key` thành `ConflictError('Checkout quote has already been used')`. Qua driver adapter, P2002 không có `meta.target`, nên thêm `violatedUniqueIndex` vào `src/infrastructure/database/prisma-error.util.ts` (đọc `meta.driverAdapterError.cause.constraint.index`).
5. **Loại lỗi theo bước:** `CheckoutCalculatorService.calculate(input, userId, now, 'quote' | 'placement')`. `VoucherService.evaluate` luôn ném `InvalidInputError`; lúc đặt đơn calculator đổi hai lỗi điều kiện Voucher (message bắt đầu bằng `Voucher "`) sang `ConflictError` cùng message, còn lỗi số tiền vượt phạm vi giữ 400 như trước.
6. **Enum cho DTO/Swagger:** `OrderStatus`, `PaymentMethod` là const trong `domain/checkout.model.ts`; `infrastructure/checkout-prisma.ts` kiểm lúc biên dịch rằng tập giá trị khớp enum Prisma (cách làm như task 44). `openapi.json` không đổi.
7. **Service không trả DTO:** `CheckoutQuoteService.quote` trả `CheckoutQuoteResult`, `PlaceCodOrderService.placeCod` trả `OrderConfirmation` (domain, tiền dạng number; cũng là JSON lưu để replay). Controller gọi `toQuoteResponse`/`toOrderResponse` trong `storefront/mappers/`, nên `application/` không import gì từ `storefront/`. `CheckoutRequest` là alias của `CheckoutInput` (cùng trường, chưa chuẩn hoá) để hai kiểu không lệch nhau.
8. **Khoá idempotency biến mất** giữa `start` (trả `false`) và `find`: ném `ConflictError('A request with this Idempotency-Key is still processing')` thay vì lỗi 500; trước đây trường hợp này rơi về P2002 → 409 của filter.
9. **Test:** `services/storefront/checkout.service.spec.ts` chuyển thành `application/checkout.spec.ts` (không còn `CheckoutService`), giữ 6 test cũ, đổi tối thiểu: dựng ba service với bản giả của `CatalogService`, `InventoryService`, `VoucherService`, hai repository, `IdempotencyStore` và `TransactionRunner`, đổi lớp lỗi mong đợi sang lỗi chung. Không thêm hay xoá test; toàn bộ 403 test đạt như trước.

## Kiểm tra

- `npm run typecheck`, `npm run build`, `npm run lint` (0 lỗi, chỉ cảnh báo có sẵn), `npm run lint:boundaries` (checkout có trong `MIGRATED_MODULES`), `npm run agents:check`: đạt.
- `npm test`: 50 file, 403 test đạt.
- `npm run openapi:write` rồi `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated|@nestjs-cls" src/modules/checkout | grep -v /infrastructure/` rỗng; `domain/` và `application/` không dùng HTTP exception.
- `npm run test:e2e` chỉ chạy trên CI (DB cục bộ là DB dev).

## Bug phát hiện, không sửa

- **Bug có sẵn — thứ tự khoá Giá khuyến mãi** (đã ghi ở task 44): `PrismaSalePriceRepository.lockVariants` khoá `product_variants` không có `ORDER BY id`, còn đặt đơn khoá theo id tăng dần; tạo/sửa Giá khuyến mãi trên nhiều Biến thể cùng lúc với đặt đơn có thể deadlock. Đề xuất ticket sửa riêng.
- Đặt đơn chưa ghi `inventory_movements` khi trừ tồn (task 51 đã có).
- Lỗi P2002 khác ngoài `orders_quote_id_key` trong giao dịch đặt đơn (ví dụ trùng `order_number` ngẫu nhiên) rơi xuống `AllExceptionsFilter` như trước; chưa retry sinh mã đơn mới.
- Chưa có test cho `CheckoutCalculatorService` theo bước, hai adapter mới và nhánh replay khi `start` trả `false` (giai đoạn test được hoãn).

## Code review

Review nhánh mức high: không thấy hồi quy hành vi so với `checkout.service.ts` cũ (thứ tự khoá, 400/404 so với 409, đầu vào dấu vân tay, replay idempotency, hình dạng response). Đã sửa trong PR: service trả DTO/gọi mapper của `storefront/` (mục 7), lỗi 500 khi khoá idempotency biến mất (mục 8), `CheckoutRequest` trùng `CheckoutInput`, tên file spec. Ghi nhận, không sửa:

- Lúc đặt đơn, calculator đổi lỗi Voucher sang 409 bằng cách so tiền tố message `Voucher "`. Message là hợp đồng đã ghi trong `VoucherService.evaluate`; đổi wording ở voucher sẽ làm lỗi thành 400. Nên có lớp lỗi hoặc mã lý do riêng ở voucher (đổi API module voucher, ngoài phạm vi refactor).
- **Có sẵn:** hai request khác `Idempotency-Key` cùng đặt một Tính thử: request sau chờ khoá Tính thử, rồi nhận 409 `Price, stock, voucher, or shipping changed; request a new quote` (tồn kho đã đổi) chứ không phải `Checkout quote has already been used`; nhánh unique `orders_quote_id_key` trong adapter chỉ là lưới an toàn. Hành vi y như trước.
- Rule lint chưa chặn `application/**` import `storefront/**`/`admin/**`; đề xuất thêm vào generator ở task 49.
