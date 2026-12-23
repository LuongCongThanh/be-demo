---
status: done
pr: #351
blocked-by: []
---

# Ghi Khoản thu COD khi đặt đơn và huỷ khi huỷ đơn

Cross-repo blocked by: —

## Yêu cầu

**Nguồn:** [map COD](../../initiatives/five-day-cod-slice/map.md), quyết định 19 (2026-12-23). [payments.md](../../../../canonical/architecture/modules/payments.md) §2–3, [11-database.md `cod_collections`](../../../../canonical/architecture/11-database.md), business/05 T2, T7, T9, T11.

**Vấn đề.** Đặt đơn COD và huỷ đơn COD (Ticket 28, 30, 53) đã chạy nhưng chưa có `cod_collections`, nên không có Khoản thu COD để huỷ, đánh dấu đã thu hay làm giới hạn Hoàn tiền COD. Ticket 34 (Hoàn tiền COD không vượt `cod_collections.amount`) và Ticket 117 (xuất đơn đã thu tiền) cần bảng này; chưa Ticket nào sở hữu nó.

**Phạm vi.**

- [x] Bảng `cod_collections` thuộc module `payment` theo [11-database.md](../../../../canonical/architecture/11-database.md): `order_id` UK, `amount` = Tổng tiền đơn (BR-SHP-07), `status` `pending`/`collected`/`cancelled`, `collected_at`.
- [x] `payments.createCodReceivable(order)` gọi trong transaction đặt đơn COD (T2), tạo dòng `pending`.
- [x] `payments.cancelCodReceivable(orderId)` gọi trong transaction huỷ đơn COD của Khách hàng và Staff (T7, T9), chuyển `cancelled` đúng một lần, kể cả khi huỷ đồng thời.
- [x] `payments.markCodCollected(orderId)` có trong interface public và test riêng; caller ở T11 thuộc Ticket 32.
- [x] Backfill đơn COD đang có trong cùng migration: đơn chưa ở trạng thái cuối nhận dòng `pending`, đơn `CANCELLED` nhận dòng `cancelled`. Kiểm kê số đơn trước và sau, ghi vào `## Kết quả`.
- [x] `checkout` gọi `payment` qua interface public, giữ chiều `checkout → payment` ([payments.md §1](../../../../canonical/architecture/modules/payments.md#1-trách-nhiệm)).
- [x] Kiểm thử: đặt đơn tạo `pending` với đúng số tiền, huỷ chuyển `cancelled`, huỷ đồng thời chỉ đổi một lần, rollback đặt đơn không để lại khoản thu, backfill chạy đúng trên dữ liệu có sẵn.
- [x] Cập nhật `11-database.md` (bỏ `cod_collections` khỏi danh sách chưa có), `modules/ordering.md`, `modules/payments.md` theo code.

**Ngoài phạm vi.** Gọi `markCodCollected` khi GHN báo Đã giao (Ticket 32). Huỷ khoản thu ở T12, T14 (Ticket 32, 33). Đối soát tiền GHN chuyển về. API đọc Khoản thu COD trên back-office.

**Tiêu chí hoàn tất.**

- [x] OpenAPI không đổi.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` đạt.

## Kết quả

- PR #351. Bảng `cod_collections` (migration `20261223110000_cod_collections`): UK `order_id`, `amount` = Tổng tiền đơn với CHECK `>= 0`, CHECK `collected_at` có giá trị khi và chỉ khi `COLLECTED`, FK RESTRICT, `created_at`/`updated_at`; enum Prisma viết hoa `PENDING`/`COLLECTED`/`CANCELLED` như các enum khác.
- `PaymentService.createCodReceivable` chạy trong giao dịch đặt đơn COD (T2); `cancelCodReceivable` trong giao dịch huỷ của Khách hàng và Staff (T7, T9), đổi bằng `UPDATE … WHERE status = PENDING` nên chỉ một lần kể cả khi đồng thời; thiếu khoản thu thì 500 và rollback. `markCodCollected` có test, chưa có caller (Ticket 32).
- Kiểm tra: unit 1085/1085; e2e của Ticket 107/107 (16 spec, gồm race và rollback trên đường đặt đơn thật); `npm run test:e2e` đủ bộ 690 đạt, 1 skip sẵn có; OpenAPI không đổi.
- Kiểm kê DB dev `nestjs_demo` quanh migration `20261223110000_cod_collections` (2026-12-23): trước khi áp, 0 đơn (mọi phương thức, mọi trạng thái), chưa có `cod_collections`; sau `prisma migrate deploy`, 0 khoản thu, 0 dòng lệch Tổng tiền đơn, 0 đơn COD chưa cuối hoặc đã huỷ thiếu khoản thu. Backfill trên dữ liệu có đủ trạng thái kiểm bằng TC-COD-008.
