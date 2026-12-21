---
status: done
pr: #338
blocked-by: []
---

# Gia cố transaction đặt đơn: thứ tự khoá, khoá và đóng giỏ, sinh lại Mã đơn, bỏ import thừa

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 87, Ticket 91, Ticket 92 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 55 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**What to build:** Sửa Giá khuyến mãi và đặt đơn cùng khoá các dòng `product_variants` theo cùng một thứ tự, để hai giao dịch không chờ nhau thành deadlock.

**Blocked by:** —

**Nguồn:** lỗi có từ trước, ghi trong report task 46 (2026-11-29). `PrismaSalePriceRepository.lockVariants` (`src/modules/catalog/pricing/data/prisma-sale-price.repository.ts`) chạy `SELECT … FOR UPDATE` không có `ORDER BY id`, trong khi checkout khoá theo thứ tự id. Cần làm sớm vì checkout COD của Phase 2 chạy song song với thao tác giá trên Back-office.

### Phạm vi

- [x] `lockVariants` khoá theo `ORDER BY id`, cùng thứ tự với checkout.
- [x] Rà mọi chỗ khác dùng `FOR UPDATE` trên `product_variants` hoặc `inventory_levels`; chỗ nào khoá nhiều dòng thì cũng theo `ORDER BY id`. Ghi danh sách đã rà trong report.
- [x] Test integration trên Postgres thật: sửa Giá khuyến mãi của hai Biến thể song song với đặt đơn chứa hai Biến thể đó theo thứ tự ngược, không phát sinh deadlock.
- [x] Hành vi và Swagger không đổi.

### Phần gộp từ Ticket 87: Checkout khoá giỏ và đóng giỏ sau khi đặt đơn

**Blocked by:** —

**Nguồn:** [ADR 0009](../../../../canonical/adr/0009-cart-row-lock-over-optimistic-version.md); phát hiện khi rà tài liệu (Ticket 85).

#### Vấn đề

ADR 0009, `architecture/04-data-flows.md` và `architecture/modules/ordering.md` viết rằng checkout khoá dòng `carts` rồi đặt giỏ sang `CHECKED_OUT`. Code làm khác:

- `checkout/application/place-cod-order.service.ts:57` chỉ khoá quote.
- `lockActiveCart` là hàm private của `CartService`, chỉ dùng khi sửa giỏ. `CartModule` không export gì cho checkout.
- Không có chỗ nào đặt `CartStatus.CHECKED_OUT`. Sau khi đặt đơn, giỏ vẫn `ACTIVE` và còn đủ dòng.

Hệ quả cần xác nhận: người mua có thể sửa giỏ trong lúc đặt đơn, và sau khi đặt đơn vẫn thấy giỏ cũ.

#### Việc cần làm

- [x] Viết e2e tái hiện: đặt đơn COD xong, đọc lại giỏ. Kỳ vọng theo ADR 0009 là giỏ không còn `ACTIVE`.
- [x] Checkout khoá dòng `carts` theo thứ tự khoá ở ADR 0009, trong cùng transaction đặt đơn, rồi đặt `CHECKED_OUT`.
- [x] Test đồng thời: sửa giỏ và đặt đơn cùng lúc không làm đơn lệch với quote.
- [x] Nếu quyết định khác ADR 0009 (ví dụ chỉ dựa vào quote), viết ADR mới thay ADR 0009 thay vì sửa code. Không áp dụng: code làm theo ADR 0009.
- [x] Bỏ phần "partial" của ADR 0009 khi xong.

### Phần gộp từ Ticket 91: Sinh lại Mã đơn khi trùng thay vì làm hỏng request đặt đơn

**Blocked by:** —

**Nguồn:** Ticket 85 phát hiện [04-data-flows.md §7](../../../../canonical/architecture/04-data-flows.md#7-mã-đơn) yêu cầu "trùng → sinh lại và thử lại trong cùng request, tối đa vài lần", nhưng code không thử lại.

#### Vấn đề

- `checkout/domain/checkout-input.ts:62-66` (`newOrderNumber`): `FS<YYMM>-` + 6 ký tự ngẫu nhiên từ bảng 32 ký tự, khoảng 1,07 tỷ giá trị mỗi tháng.
- `checkout/application/place-cod-order.service.ts:76-77`: gọi `newOrderNumber()` một lần rồi `orders.create`.
- `prisma/schema/schema.prisma:315`: `orderNumber … @unique`.
- `checkout/infrastructure/prisma-order.repository.ts:31-37`: chỉ bắt unique `quote_id` (trả `409`); unique `order_number` rơi xuống lỗi `500`. Người mua thấy lỗi dù không làm gì sai, và phải gửi lại.

Lỗi unique trong một transaction PostgreSQL huỷ cả transaction đó. `PlaceCodOrderService` tạo đơn bên trong `TransactionRunner.run()` (propagation mặc định Required, `infrastructure/database/cls-transaction-runner.ts:9`), nên không bắt lỗi rồi thử lại trong cùng transaction được.

#### Hành vi mong đợi

- Trùng `order_number` → sinh Mã đơn mới và thử lại trong cùng request, tối đa 3 lần (số này ghi trong code và 04-data-flows §7). Hết số lần → lỗi `5xx` có log, không tạo gì.
- Lỗi unique khác giữ nguyên hành vi: trùng `quote_id` vẫn `409 Checkout quote has already been used`.
- Thử lại không làm trùng tác động: một request thành công chỉ có một Order, một lượt Voucher, một lần trừ Tồn kho, một bản ghi Idempotency-Key.
- Cách làm (chọn trong `plan.md`): `INSERT … ON CONFLICT (order_number) DO NOTHING RETURNING` rồi sinh lại khi không có dòng trả về; hoặc savepoint quanh câu `INSERT`. Không chạy lại cả transaction từ đầu, vì Idempotency-Key và khoá Tính thử đã được giữ trong transaction đó.

#### Việc cần làm

- [x] Cho `PlaceCodOrderService` nhận bộ sinh Mã đơn qua tham số hoặc provider để test thay được; mặc định vẫn `newOrderNumber`.
- [x] `OrderRepository.create` báo riêng trường hợp trùng `order_number` (kết quả hoặc lỗi riêng), không gộp với `quote_id`.
- [x] Vòng thử lại tối đa 3 lần ở application.
- [x] Sửa [04-data-flows.md](../../../../canonical/architecture/04-data-flows.md#7-mã-đơn) §7: bỏ câu "Hiện tại chưa thử lại".

#### Tiêu chí hoàn tất

- [x] Mã đơn sinh ra trùng một đơn có sẵn ở lần đầu → request vẫn `201` với Mã đơn khác.
- [x] Trùng cả 3 lần → lỗi, không có Order, Hàng chờ xuất, lượt Voucher hay Tồn kho bị đổi.
- [x] Trùng `quote_id` vẫn `409`.
- [x] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt.

#### Ngoài phạm vi

- Đổi định dạng hay độ dài Mã đơn (BR-ORD-03).
- Đặt đơn online ([Ticket 29](../todo/29-online-payment/spec.md)); nếu đặt đơn online dùng chung đường tạo Order thì hưởng cách thử lại này.

#### Cách kiểm thử

Theo [testing/strategy.md](../../../../canonical/testing/strategy.md):

- Unit application: fake `OrderRepository` báo trùng `order_number` một lần rồi thành công → bộ sinh được gọi hai lần, kết quả là Order thứ hai; báo trùng ba lần → lỗi; báo trùng `quote_id` → `409`, không thử lại.
- Integration DB (`test/system/checkout-race.e2e-spec.ts` hoặc file mới): tạo sẵn một Order, cho bộ sinh trả đúng Mã đơn đó ở lần đầu, đặt đơn qua app thật; kiểm `201`, Mã đơn khác, và đếm Order, `voucher_usages`, `awaiting_dispatch_items`, `idempotency_keys` đúng một. Không mock Prisma hay `TransactionRunner`.
- Test tên bắt đầu bằng mã luật, ví dụ `it('BR-ORD-03: sinh lại Mã đơn khi trùng')`.

### Phần gộp từ Ticket 92: Bỏ `PaymentModule` khỏi `imports` của `CheckoutModule` khi chưa dùng

**Blocked by:** —

**Nguồn:** Ticket 85 phát hiện khi rà `src/modules/checkout`.

#### Vấn đề

- `checkout/checkout.module.ts:15,25`: import và khai `PaymentModule` trong `imports`.
- Không file nào trong `src/modules/checkout/` dùng `PaymentService` hay thứ gì của `payment`; đặt đơn hiện chỉ có COD.
- `PaymentModule` không được import ở module nào khác. Dòng này được thêm ở PR #156 (Ticket 29 phần 01) để chuẩn bị cho phần 02.

Import thừa làm app dựng provider của `payment` (cấu hình Cổng, adapter VNPay/MoMo) mà không dùng, và làm `CheckoutModule` trông như đã phụ thuộc `payment`.

#### Hành vi mong đợi

- `CheckoutModule.imports` chỉ gồm module mà checkout đang dùng.
- Hành vi, route và Swagger không đổi.

#### Việc cần làm

- [x] Xoá import và mục `PaymentModule` trong `checkout.module.ts`.
- [x] Kiểm app vẫn khởi động khi thiếu biến môi trường của VNPay/MoMo.

#### Tiêu chí hoàn tất

- [x] `grep -rn "PaymentModule" src/modules/checkout` không còn kết quả.
- [x] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt; `openapi:write` diff rỗng.

#### Ngoài phạm vi

- Xoá module `payment`, hoặc đổi code của nó.
- Nối checkout với `payment` cho đơn online: [Ticket 29](../todo/29-online-payment/spec.md) phần 02.

#### Rủi ro

[Ticket 29](../todo/29-online-payment/spec.md) phần 02 cho `checkout` gọi `PaymentService` (chiều `checkout → payment`, [payments.md §1](../../../../canonical/architecture/modules/payments.md#1-trách-nhiệm)), nên sẽ thêm lại đúng dòng này. Chỉ làm Ticket này khi phần 02 chưa bắt đầu. Nếu phần 02 đã bắt đầu, chuyển Ticket sang `wontfix` với lý do đó.

#### Cách kiểm thử

Theo [testing/strategy.md](../../../../canonical/testing/strategy.md): không thêm test mới vì hành vi không đổi. Bộ API test hiện có (`test/storefront/checkout/`, `test/system/checkout-race.e2e-spec.ts`) chạy app thật qua `test/support/create-test-app.ts`, nên khởi động app thiếu provider nào là đỏ. Contract test (`openapi:write` + `git diff --exit-code`) bảo đảm Swagger không đổi.

## Kết quả

- PR #338. Giá khuyến mãi khoá `product_variants` theo `ORDER BY id`, cùng thứ tự với checkout. Rà `FOR UPDATE` trên `product_variants` và `inventory_levels`: chỉ `PrismaSalePriceRepository.lockVariants` thiếu thứ tự; `findPurchasable` theo `id`, `findLevels` theo `variant_id`, `findVariant` một dòng.
- Đặt đơn COD gọi `CartService.checkOutActiveCart` ngay sau Idempotency-Key, trước khoá Tính thử: khoá giỏ `ACTIVE` của người mua, đọc lại, đặt `CHECKED_OUT` trong cùng giao dịch. Không so dòng giỏ với Tính thử (Tính thử vẫn nhận `items` từ client). [ADR 0009](../../../../canonical/adr/0009-cart-row-lock-over-optimistic-version.md) bỏ trạng thái "partial".
- Mã đơn sinh qua Port `OrderNumberGenerator` (mặc định `RandomOrderNumberGenerator`). `PrismaOrderRepository.create` đặt savepoint `create_order`; trùng `order_number` lùi về savepoint và trả `duplicate-order-number`; `PlaceCodOrderService` thử tối đa 3 lần, hết lượt là 500 không ghi gì. Trùng `quote_id` vẫn 409. [04-data-flows](../../../../canonical/architecture/04-data-flows.md) §4, §7 sửa theo.
- `CheckoutModule` bỏ `PaymentModule`, import `CartModule`; app khởi động không cần biến VNPay/MoMo.
- Kiểm: unit 843/843, e2e 550 passed / 2 skipped; TC-LOCK-001..002, TC-CHK-007..009, TC-CART-011..013, TC-ORDNO-001..006. Báo cáo giao Ticket: `.delivery/tickets/55-checkout-transaction-hardening/`.

Còn lại:

- Đóng giỏ khi đơn không gồm đủ dòng giỏ: dòng giỏ còn lại mất theo. Nối Tính thử với giỏ là việc sau (Ticket 26).
- TC-LOCK-002 không tái hiện deadlock ổn định trên code cũ; TC-LOCK-001 là test đỏ cho thứ tự khoá.
