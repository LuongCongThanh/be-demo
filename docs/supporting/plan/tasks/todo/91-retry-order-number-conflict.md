---
status: todo
pr:
blocked-by: []
---

# Sinh lại Mã đơn khi trùng thay vì làm hỏng request đặt đơn

## Yêu cầu

**Blocked by:** —

**Nguồn:** Ticket 85 phát hiện [04-data-consistency.md §7](../../../../canonical/architecture/04-data-consistency.md#7-mã-đơn) yêu cầu "trùng → sinh lại và thử lại trong cùng request, tối đa vài lần", nhưng code không thử lại.

### Vấn đề

- `checkout/domain/checkout-input.ts:62-66` (`newOrderNumber`): `FS<YYMM>-` + 6 ký tự ngẫu nhiên từ bảng 32 ký tự, khoảng 1,07 tỷ giá trị mỗi tháng.
- `checkout/application/place-cod-order.service.ts:76-77`: gọi `newOrderNumber()` một lần rồi `orders.create`.
- `prisma/schema/schema.prisma:315`: `orderNumber … @unique`.
- `checkout/infrastructure/prisma-order.repository.ts:31-37`: chỉ bắt unique `quote_id` (trả `409`); unique `order_number` rơi xuống lỗi `500`. Người mua thấy lỗi dù không làm gì sai, và phải gửi lại.

Lỗi unique trong một transaction PostgreSQL huỷ cả transaction đó. `PlaceCodOrderService` tạo đơn bên trong `TransactionRunner.run()` (propagation mặc định Required, `infrastructure/database/cls-transaction-runner.ts:9`), nên không bắt lỗi rồi thử lại trong cùng transaction được.

### Hành vi mong đợi

- Trùng `order_number` → sinh Mã đơn mới và thử lại trong cùng request, tối đa 3 lần (số này ghi trong code và 04-data-consistency §7). Hết số lần → lỗi `5xx` có log, không tạo gì.
- Lỗi unique khác giữ nguyên hành vi: trùng `quote_id` vẫn `409 Checkout quote has already been used`.
- Thử lại không làm trùng tác động: một request thành công chỉ có một Order, một lượt Voucher, một lần trừ Tồn kho, một bản ghi Idempotency-Key.
- Cách làm (chọn trong `plan.md`): `INSERT … ON CONFLICT (order_number) DO NOTHING RETURNING` rồi sinh lại khi không có dòng trả về; hoặc savepoint quanh câu `INSERT`. Không chạy lại cả transaction từ đầu, vì Idempotency-Key và khoá Tính thử đã được giữ trong transaction đó.

### Việc cần làm

- [ ] Cho `PlaceCodOrderService` nhận bộ sinh Mã đơn qua tham số hoặc provider để test thay được; mặc định vẫn `newOrderNumber`.
- [ ] `OrderRepository.create` báo riêng trường hợp trùng `order_number` (kết quả hoặc lỗi riêng), không gộp với `quote_id`.
- [ ] Vòng thử lại tối đa 3 lần ở application.
- [ ] Sửa [04-data-consistency.md](../../../../canonical/architecture/04-data-consistency.md) §7: bỏ câu "Hiện tại chưa thử lại".

### Tiêu chí hoàn tất

- [ ] Mã đơn sinh ra trùng một đơn có sẵn ở lần đầu → request vẫn `201` với Mã đơn khác.
- [ ] Trùng cả 3 lần → lỗi, không có Order, Hàng chờ xuất, lượt Voucher hay Tồn kho bị đổi.
- [ ] Trùng `quote_id` vẫn `409`.
- [ ] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt.

### Ngoài phạm vi

- Đổi định dạng hay độ dài Mã đơn (BR-ORD-03).
- Đặt đơn online ([Ticket 29](29-online-payment/spec.md)); nếu đặt đơn online dùng chung đường tạo Order thì hưởng cách thử lại này.

### Cách kiểm thử

Theo [testing/strategy.md](../../../../canonical/testing/strategy.md):

- Unit application: fake `OrderRepository` báo trùng `order_number` một lần rồi thành công → bộ sinh được gọi hai lần, kết quả là Order thứ hai; báo trùng ba lần → lỗi; báo trùng `quote_id` → `409`, không thử lại.
- Integration DB (`test/system/checkout-race.e2e-spec.ts` hoặc file mới): tạo sẵn một Order, cho bộ sinh trả đúng Mã đơn đó ở lần đầu, đặt đơn qua app thật; kiểm `201`, Mã đơn khác, và đếm Order, `voucher_usages`, `awaiting_dispatch_items`, `idempotency_keys` đúng một. Không mock Prisma hay `TransactionRunner`.
- Test tên bắt đầu bằng mã luật, ví dụ `it('BR-ORD-03: sinh lại Mã đơn khi trùng')`.
