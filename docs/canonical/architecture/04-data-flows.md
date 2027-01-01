# 04. Luồng dữ liệu, transaction và xử lý bất đồng bộ

> Trạng thái: **Đã chốt cho MVP**. Nguồn nghiệp vụ: [`../business/04-business-rules.md`](../business/04-business-rules.md), [`../business/05-order-lifecycle.md`](../business/05-order-lifecycle.md). Schema: [`./11-database.md`](11-database.md).

**Chưa triển khai** (đọc là thiết kế đích, không phải hành vi hiện tại):

- Đặt đơn online tạo Giữ hàng (T1), Thanh toán thành công (T3) và job hết hạn (T4) (§2.1, §3): bảng `inventory_reservations` và các hàm `InventoryService.reserve`, `convertReservations`, `releaseReservations` đã có ([Ticket 88](../../supporting/plan/tasks/done/88-inventory-reservation-rows.md)), chưa có caller ([Ticket 29](../../supporting/plan/tasks/todo/29-online-payment/spec.md)).
- Cuộc đua thanh toán ↔ hết hạn (§3): chưa có IPN ([Ticket 29](../../supporting/plan/tasks/todo/29-online-payment/spec.md)). Hoàn tiền (§5) đã có ([Ticket 34](../../supporting/plan/tasks/todo/34-returns-refunds.md)) cho Đổi trả; nguồn từ huỷ, Hoàn hàng đơn online (Ticket 106) và IPN (Ticket 29) chưa có nơi gọi. Sự kiện `refunds.*` phát ở Ticket 35.
- Outbox (§10): bảng, dispatcher, BullMQ và worker `src/worker.ts` đã có ([Ticket 125](../../supporting/plan/tasks/done/125-transactional-outbox.md)), và có producer, consumer nghiệp vụ đầu tiên: bàn giao tạo Vận đơn GHN (Ticket 32). Email (Ticket 35) và thanh toán online (Ticket 29) chưa có. Redis dùng cho rate limit ([03-api.md §1](./03-api.md#1-request-pipeline)) và hàng đợi BullMQ của worker.
- Nhận IPN (§9): bảng `payment_notifications` đã có, endpoint và xử lý chưa có ([Ticket 29](../../supporting/plan/tasks/todo/29-online-payment/spec.md)). Webhook GHN, `shipment_events` và Đối soát GHN đã có ([Ticket 128](../../supporting/plan/tasks/done/128-ghn-status-reconciliation.md), [modules/fulfillment.md §5.2](modules/fulfillment.md#52-cập-nhật-trạng-thái-giao)): worker `checkout` áp dụng T11, T12, Cờ `shipment_exception`, đổi đơn trực tiếp chứ không qua outbox.
- Job định kỳ (§12): mới có quét dòng outbox kẹt (5 phút) và dọn outbox `done` (hằng ngày) trong worker (Ticket 125), cùng Đối soát GHN (15 phút) và áp dụng `shipment_events` (mỗi phút) (Ticket 128). Riêng hàng đợi dịch tên Danh mục chạy bằng `setInterval` trong process API (`CategoryTranslationService`), không qua BullMQ.
- Email hiện gửi đồng bộ trong request (xác thực email, quên mật khẩu) qua `infrastructure/mail`.

Request của Người mua không chờ tác dụng phụ không thiết yếu (email, tạo Vận đơn, thống kê). Mọi việc đó đi qua outbox hoặc job, chạy trong **worker** tách khỏi API.

## 1. Nguyên tắc

- PostgreSQL là nguồn dữ liệu duy nhất cho trạng thái thương mại (Order, Tồn kho, Giữ hàng, Thanh toán, Hoàn tiền, Voucher). Redis chỉ là cache/rate-limit/queue ([ADR 0008](../adr/0008-redis-outage-degrades-not-unready.md)).
- Mỗi chuyển trạng thái nghiệp vụ là **một transaction**: thay đổi aggregate + bộ đếm Tồn kho + bản ghi lịch sử (BR-INV-09, audit back-office) + dòng outbox ([ADR 0003](../adr/0003-inventory-reservations-and-transactional-outbox.md)). Side effect bên ngoài (email, GHN, Cổng thanh toán) chỉ chạy sau commit, qua outbox ([04-data-flows.md](04-data-flows.md#10-transactional-outbox-và-danh-mục-sự-kiện) mục 10).
- Transaction mở bằng `TransactionRunner.run()` ở service điều phối; adapter tự nhập vào giao dịch đang mở nên không truyền `tx` qua Port hay service công khai. Transaction xuyên module chạy qua service công khai của từng module chủ bảng; khoá dòng (`SELECT ... FOR UPDATE`) đặt ở adapter của module đó, caller yêu cầu bằng `{ lockForUpdate: true }`. Hợp đồng đầy đủ: [module-architecture-conventions.md §6](../conventions/module-architecture-conventions.md#6-transaction).
- Ưu tiên **conditional update một câu lệnh** (`UPDATE ... WHERE <điều kiện> RETURNING`) thay cho đọc-rồi-ghi; 0 dòng bị ảnh hưởng nghĩa là thua cuộc đua → từ chối hoặc đi nhánh xử lý riêng.
- Số tiền là số nguyên VND; không dùng số thực (BR-CAT-04, BR-VCH-10).
- Thời điểm so hạn dùng `clock_timestamp()`, không dùng `now()` (cố định từ đầu transaction, sai khi phải chờ lock).

### 1.1. Thứ tự khoá của Sản phẩm

Mọi thao tác đổi điều kiện đăng bán (BR-CAT-20.5) khoá dòng `products` bằng `ProductRepository.findById(id, { lockForUpdate: true })` rồi mới đọc và kiểm, nên các thao tác trên cùng Sản phẩm nối đuôi nhau. Thứ tự khoá theo luồng:

| Luồng                                                                         | Thứ tự khoá                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sửa Sản phẩm (`AdminProductService.update`)                                   | `products` → khoá cây Danh mục khi body có `categoryId` (advisory lock, [ADR 0033](../adr/0033-category-leaf-only-enforced-with-tree-lock.md)) → Vải `FOR SHARE` khi phải kiểm đăng bán (`publishCounts`) → Bộ vest đang dùng món, khi đổi trạng thái hoặc điều kiện đăng bán. Tạo Sản phẩm chỉ lấy khoá cây. |
| Đổi giá hoặc trạng thái Biến thể (`AdminProductVariantService.updateVariant`) | `products` (khi đổi trạng thái) → `product_variants` (`findVariant(…, { lockForUpdate: true })`, khi đổi giá); archive thì tiếp như hàng dưới.                                                                                                                                                                |
| Đổi trạng thái Sản phẩm, archive Biến thể                                     | `products` → Vải `FOR SHARE` khi Sản phẩm `ACTIVE` bật May đo (`publishCounts`) → Bộ vest `ACTIVE` đang dùng Sản phẩm làm món (`FOR UPDATE OF p`, theo id).                                                                                                                                                   |
| Tạo Biến thể, xoá ảnh                                                         | Chỉ `products`.                                                                                                                                                                                                                                                                                               |
| Đăng bán hoặc giữ `ACTIVE` khi May đo bật (`publishCounts`)                   | `products` → mọi Vải trong danh sách của Sản phẩm `FOR SHARE`. Thay danh sách Vải (`AdminProductFabricService.setFabrics`) cũng khoá Vải mới thêm `FOR SHARE` sau `products`.                                                                                                                                 |
| Ẩn Vải (`FabricService.update`)                                               | `fabrics` (dòng được ghi ẩn) → Sản phẩm `ACTIVE` bật May đo đang dùng Vải (`FOR UPDATE OF p`, theo id). Ngược chiều hàng trên: hai luồng chạy cùng lúc trên cùng Sản phẩm và Vải có thể deadlock; PostgreSQL huỷ một giao dịch.                                                                               |
| Liên kết món vào Bộ vest (`AdminSuitService.setComponents`)                   | món `FOR SHARE` (theo id) → Bộ vest `products`. Thao tác trên món khoá món rồi Bộ vest, cùng chiều.                                                                                                                                                                                                           |

## 2. Ba đại lượng Tồn kho

| Đại lượng           | Ý nghĩa                                                                             | Nguồn                                                                              |
| ------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Tồn kho (`on_hand`) | Hàng có thể bán theo Biến thể × Kho (MVP một Kho)                                   | BR-INV-01                                                                          |
| Giữ hàng            | Bản ghi `inventory_reservations` có hạn 15 phút, chỉ cho đơn online chưa thanh toán | BR-INV-05, ADR 0003                                                                |
| Hàng chờ xuất       | Phần đã trừ Tồn kho nhưng chưa Bàn giao, theo Mã đơn × Biến thể                     | BR-INV-10, [ADR 0010](../adr/0010-stock-decremented-at-order-awaiting-dispatch.md) |

- **Số lượng bán được** = Tồn kho − tổng `quantity` của Giữ hàng `active` có `expires_at > clock_timestamp()` (BR-INV-02), không âm. Tổng tính từ bản ghi mỗi lần đọc, không có bộ đếm: Giữ hàng quá hạn thôi trừ ngay cả khi job chưa đổi trạng thái.
- **Hàng trên kệ** = Tồn kho + Hàng chờ xuất (dùng cho Kiểm kê, BR-INV-12).
- Ràng buộc DB: `on_hand >= 0`; số lượng dòng > 0 (`inventory_reservations.quantity > 0`); một Giữ hàng `active` mỗi đơn × Biến thể.
- Giỏ hàng không chạm Tồn kho (BR-INV-03).

### 2.1. Chuyển động Tồn kho theo sự kiện

| Sự kiện                                     | Giữ hàng                    | Tồn kho                                                                                                                                    | Hàng chờ xuất      |
| ------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| Đặt đơn COD (T2)                            | —                           | `−qty` có điều kiện                                                                                                                        | `+qty`             |
| Đặt đơn online (T1)                         | tạo `active`                | —                                                                                                                                          | —                  |
| Thanh toán thành công (T3)                  | `active → converted`        | `−qty`                                                                                                                                     | `+qty`             |
| Hết hạn / huỷ chưa thanh toán (T4, T5)      | `active → expired/released` | —                                                                                                                                          | —                  |
| Huỷ trước Đang giao (T7, T9)                | —                           | `+qty`                                                                                                                                     | `−qty` (BR-INV-07) |
| Vận đơn tạo xong (T10)                      | —                           | —                                                                                                                                          | xoá dòng của đơn   |
| Hoàn hàng / Đổi trả nhập lại (BR-INV-08)    | —                           | `+qty` khi Staff xác nhận, **một lần** (idempotent theo đơn/yêu cầu); movement `return_to_sender` (Hoàn hàng) / `return_restock` (Đổi trả) | —                  |
| Nhập kho, điều chỉnh, Kiểm kê (US-701..703) | —                           | `±qty`, giảm không vượt Số lượng bán được (BR-INV-11)                                                                                      | —                  |

Mọi dòng trên ghi một bản ghi sổ biến động (loại, số lượng, đơn liên quan, người thực hiện — BR-INV-09).

### 2.2. Trừ/giữ có điều kiện

Bảng `inventories` có một dòng mỗi Biến thể (chưa có Kho). `reserved(:v)` là tổng `quantity` của Giữ hàng `active` có `expires_at > clock_timestamp()` của Biến thể đó. Trừ Tồn kho (COD, T3) là một câu lệnh có điều kiện (`PrismaInventoryRepository.decrementIfSufficient`):

```sql
UPDATE inventories
SET quantity = quantity - :qty
WHERE variant_id = :v
  AND quantity >= :qty + reserved(:v);
```

Giữ hàng (T1, `InventoryService.reserve`) khoá dòng `inventories` (`SELECT … FOR UPDATE`), đọc `quantity − reserved(:v)` rồi `INSERT` một dòng `inventory_reservations` `active` mỗi Biến thể; khoá dòng tồn tuần tự hoá hai lần giữ cùng Biến thể. Các dòng được khoá theo **`variant_id` tăng dần** để hai đơn chung nhiều Biến thể không deadlock. Bất kỳ dòng nào trả 0 dòng → rollback toàn bộ, trả danh sách Biến thể thiếu và số còn lại (BR-INV-06). Hai người cùng mua món cuối: câu lệnh của B bị chặn bởi row lock của A, đánh giá lại sau khi A commit và thua; nếu A rollback thì B thắng.

## 3. Cuộc đua thanh toán ↔ hết hạn Giữ hàng

Xử lý theo `business/05-order-lifecycle.md` §4.1. Khi nhận IPN/Đối soát thành công (đã qua dedup, BR-PAY-03) và số tiền khớp (BR-PAY-04):

1. Khoá dòng Order (`SELECT ... FOR UPDATE`).
2. Nếu Order `PENDING_PAYMENT`:
   - `UPDATE inventory_reservations SET status='converted' WHERE order_id=:o AND status='active' AND expires_at > clock_timestamp()` — tất cả dòng của đơn cùng lúc.
   - Đủ dòng → T3.
   - Không đủ (đã quá hạn nhưng job chưa huỷ) → thử trừ lại theo §2.2; được thì T3, không được thì T4 rồi coi như đơn đã huỷ.
3. Nếu Order không còn `PENDING_PAYMENT` (đã huỷ, hoặc đã `PLACED` bởi Thanh toán khác) → giữ nguyên Order, tạo yêu cầu Hoàn tiền + Cờ cần xử lý, phát `ordering.unexpected-payment-received` (BR-PAY-05). IPN lặp của chính Thanh toán đã đưa đơn vào `PLACED` thì bỏ qua.

Job huỷ đơn quá hạn (T4) cũng khoá dòng Order và chỉ huỷ khi vẫn `PENDING_PAYMENT`, nên hai bên tuần tự hoá trên cùng một khoá; job tạm dừng khi hàng đợi IPN dồn ứ ([vòng đời đơn §4.1](../business/05-order-lifecycle.md#41-tiền-về-cho-đơn-không-còn-chờ-thanh-toán)).

## 4. Giỏ hàng

- Checkout và mọi thao tác sửa giỏ đều `SELECT ... FOR UPDATE` dòng `carts` và yêu cầu `status='active'` ([ADR 0009](../adr/0009-cart-row-lock-over-optimistic-version.md)). Checkout chuyển `active → checked_out` trong cùng transaction tạo Order, nên checkout thứ hai trên cùng giỏ (khác Idempotency-Key) thua.
  - Thứ tự khoá khi đặt đơn COD: Idempotency-Key → `checkout_quotes` → `carts` → `product_variants` (`id` tăng dần) → `inventory` (`variant_id` tăng dần) → `vouchers`. Khách hàng huỷ đơn COD (T7) khoá `orders` → `inventory` (`variant_id` tăng dần) → `UPDATE` có điều kiện trên `voucher_usages` rồi `vouchers`, không khoá `carts` hay `product_variants`. Thao tác sửa giỏ chỉ khoá `carts`; sửa Giá khuyến mãi khoá `product_variants` theo `id` tăng dần, nên không chờ vòng với đặt đơn.
  - Tính thử nhận dòng hàng từ client, không đọc giỏ: checkout trừ khỏi giỏ `ACTIVE` đúng Biến thể và số lượng của Tính thử (về 0 thì xoá dòng) và chỉ đóng giỏ (`CHECKED_OUT`) khi hết dòng; không có giỏ thì bỏ qua. Lần đặt thứ hai trên cùng Tính thử (khác Idempotency-Key) thua nhờ unique `orders.quote_id`.
- Một Khách hàng chỉ có một giỏ `active`; không có luồng gộp giỏ theo ADR 0027. Giỏ của Khách hàng không có TTL được quy định trong business; chưa thêm cơ chế hết hạn tự động.
- Ràng buộc unique `(cart_id, variant_id)`; số lượng 1..10.

## 5. Hoàn tiền

- Tổng các Hoàn tiền `requested` + `refunded` của một Thanh toán ≤ số tiền thực nhận (`payments.amount_captured`) (BR-REF-06, [ADR 0006](../adr/0006-manual-refund-mvp-scope.md)). Kiểm tra trong transaction **có khoá dòng Thanh toán**, không dựa vào check constraint (cần tổng nhiều dòng).
- Mỗi thao tác nghiệp vụ tạo Hoàn tiền được định danh ổn định bằng `(payment_id, reason, return_id)` với UK `NULLS NOT DISTINCT` trên `refunds`, partial theo `payment_id` (và theo `cod_collection_id` cho đơn COD) khác null (ví dụ huỷ: `(p, order_cancelled, null)`, tiền về ngoài dự kiến: `(p, unexpected_payment, null)`, Đổi trả: `(p, return_accepted, r)`) → xử lý lại không tạo yêu cầu thứ hai.
- Thứ tự khoá: `orders` → `returns` → `inventories` (`variant_id` tăng dần) → `payments` hoặc `cod_collections`. Mọi đường tạo Hoàn tiền khoá đơn trước nguồn tiền, vì `INSERT refunds` còn lấy khoá FK trên `orders`. Ghi nhận Đổi trả và job Hoàn tất (T13) cùng khoá `orders`, nên không có Đổi trả mở trên đơn vừa Hoàn tất.
- Đổi trả nhiều lần: số hoàn tính lũy kế theo BR-RET-07 từ `voucher_discount` đã chụp ([ADR 0012](../adr/0012-order-line-snapshot-and-voucher-allocation.md)), không tính lại từ giá hiện tại.

## 6. Lượt dùng Voucher

- Lượt dùng ghi bằng một dòng `voucher_usages(voucher_id, order_id, user_id?, phone)` **trong transaction tạo đơn** (BR-VCH-08).
- Tổng lượt: khoá dòng `vouchers` (`FOR UPDATE`) rồi đếm, hoặc bộ đếm `used_count` tăng có điều kiện `WHERE used_count < total_limit`.
- Lượt theo Người mua (BR-VCH-07): đếm usage còn hiệu lực có `user_id = :u OR phone = :p`, trong cùng transaction sau khi đã khoá dòng Voucher — để hai đơn song song của cùng một người không cùng lọt.
- Trả lượt khi huỷ trước Đang giao (T4, T5, T7, T9): đặt `voucher_usages.released_at` trong transaction huỷ và giảm bộ đếm. T14 **không** trả lượt.

## 7. Mã đơn

- Định dạng `FS<YYMM>-` + 6 ký tự ngẫu nhiên từ bảng chữ không dễ nhầm, sinh bằng CSPRNG (BR-ORD-03). Không dùng sequence (lộ thứ tự/số lượng).
- Unique index trên `orders.order_number`; trùng (xác suất rất thấp) → sinh lại và thử lại trong cùng request, tối đa 3 lần (`MAX_ORDER_NUMBER_ATTEMPTS`). `PrismaOrderRepository.create` đặt savepoint quanh `INSERT` và lùi về đó khi trùng, nên Idempotency-Key và các khoá đã giữ không mất. Hết 3 lần → `500`, không tạo gì. Trùng `quote_id` vẫn là `409`.
- Khoá nội bộ vẫn là UUID; Mã đơn chỉ dùng hiển thị. Đơn hàng lịch sử chưa gắn Tài khoản không được gán chủ mới; việc xác minh hồ sơ và yêu cầu ẩn danh theo CMP-05.9.

## 8. Idempotency

- `POST` đặt đơn và tạo link thanh toán bắt buộc header `Idempotency-Key`; lưu `(scope, key) → request hash + response` trong PostgreSQL ([03-api.md](03-api.md)). Cùng key khác body → `409` ([11-database.md](11-database.md) `idempotency_keys`).
- IPN dedup theo UK `payment_notifications(gateway, dedup_key)` (BR-PAY-03); thông báo GHN dedup theo UK `shipment_events(shipment_id, dedup_key)` (`dedup_key` dựng từ mã sự kiện/trạng thái + thời điểm GHN).
- Consumer của outbox phải idempotent ([ADR 0007](../adr/0007-outbox-done-means-downstream-ack.md)).

## 9. Thông báo từ bên ngoài (IPN, webhook GHN)

### 9.1. Nhận và lưu

1. Endpoint nhận thông báo xác thực chữ ký của Cổng thanh toán (VNPay/MoMo) hoặc GHN; sai chữ ký trả lỗi và không lưu. GHN không ký callback: `POST /webhooks/ghn` so sánh secret trong header `x-ghn-webhook-secret` với `GHN_WEBHOOK_SECRET`, sai → 401 (Ticket 128).
2. Lưu thông báo thô vào bảng inbox — `payment_notifications` (UK `(gateway, dedup_key)`, `processed_at`) hoặc `shipment_events` (UK `(shipment_id, dedup_key)`, `applied_at`, `attempts`, `next_attempt_at`) — thông báo lặp chỉ được xử lý **một lần** (BR-PAY-03).
3. Trả `2xx` cho provider ngay sau khi lưu; xử lý nghiệp vụ chạy trong worker. Return URL của Người mua không bao giờ là nguồn xác nhận (BR-PAY-02).

### 9.2. Áp dụng vào Đơn hàng

Worker đối chiếu thông báo với trạng thái hiện tại của Đơn hàng và chỉ áp dụng chuyển trạng thái hợp lệ theo bảng T1–T14 ([05-order-lifecycle.md](../business/05-order-lifecycle.md) mục 3), trong một transaction có khoá dòng Đơn hàng. Các tình huống tiền về sai số tiền (BR-PAY-04) hoặc về cho đơn không còn chờ thanh toán (BR-PAY-05) xử lý theo [ADR 0006](../adr/0006-manual-refund-mvp-scope.md).

Job huỷ đơn hết hạn (§12) **tạm dừng** khi inbox thanh toán đang dồn ứ, để thu hẹp cửa sổ "tiền về nhưng đơn đã huỷ" (business/05 mục 4.1).

### 9.3. Thông báo tới không theo thứ tự

Hệ thống không dựa vào thứ tự tới (business/05 mục 4.2):

| Trường hợp                                                                         | Xử lý                                                                                                                                            |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Trùng                                                                              | Chặn ở UK `dedup_key` lúc lưu, không xử lý lại                                                                                                   |
| Báo một bước đơn đã qua                                                            | Đặt `applied_at`/`processed_at`, không đổi gì                                                                                                    |
| Tới sớm hơn bước trước nó (vd. GHN báo đã giao khi chưa ghi nhận Vận đơn tạo xong) | Giữ `applied_at` null, tăng `attempts`, đặt `next_attempt_at` theo backoff tăng dần (1, 2, 5, 10, 30 phút…)                                      |
| Thử lại quá giới hạn (mặc định 10 lần / 24 giờ) mà vẫn chưa áp dụng được           | Ngừng thử (`next_attempt_at` null, `applied_at` vẫn null), gửi cảnh báo cho đội kỹ thuật ([08-operations.md](08-operations.md#4-cảnh-báo) mục 4) |
| Mâu thuẫn với trạng thái đơn (vd. báo đã giao khi đơn đã Hoàn hàng)                | Đặt `applied_at`, không áp dụng, chỉ ghi log                                                                                                     |

Job Đối soát (§12) là đường thứ hai: nếu thông báo bị mất hẳn, đối soát với API của provider vẫn đưa đơn về đúng trạng thái.

## 10. Transactional outbox và danh mục sự kiện

Transaction làm thay đổi trạng thái domain ghi luôn một dòng outbox (cùng commit). Dispatcher đọc outbox, đưa job vào BullMQ; consumer thực hiện tác dụng phụ.

```mermaid
flowchart LR
    Tx["Transaction nghiệp vụ"] --> Outbox[("outbox_events")]
    Outbox --> Dispatcher["Outbox dispatcher (worker)"]
    Dispatcher --> Queue["BullMQ"]
    Queue --> Email["Gửi email"]
    Queue --> Ship["Tạo / huỷ Vận đơn GHN"]
    Queue --> Stats["Thống kê"]
```

**Quy tắc:**

- Giao **at-least-once**; mọi consumer idempotent với dedup key ổn định (`event_id` + loại tác dụng phụ).
- Một dòng chỉ **xong** khi downstream xác nhận thành công hoặc đã dùng hết retry và được escalate — không phải khi enqueue (ADR 0007). Trạng thái: `pending → enqueued → done | failed`. Quét đối chiếu định kỳ phát hiện dòng kẹt ở `enqueued` quá ngưỡng và enqueue lại.
- **Payload không chứa PII**: chỉ ID và mã (order_id, payment_id, mã đơn). Consumer đọc dữ liệu cần thiết từ DB lúc chạy.
- Dòng `done` được xoá sau **90 ngày** (business/06 mục 5).

**Cách chạy (Ticket 125, `src/infrastructure/outbox`):**

- Ghi: port `Outbox.publish({ type, aggregateType, aggregateId, payload })` dùng client của giao dịch đang mở; gọi ngoài giao dịch thì ném lỗi. `type` dạng `<module>.<sự-kiện>`, payload phẳng (chuỗi, số, boolean, null).
- Dispatcher trong worker, mỗi giây: khoá lô 100 dòng `pending` đến hạn (`FOR UPDATE SKIP LOCKED`), chuyển `enqueued` với hạn kiểm 15 phút và commit, rồi mới thêm job BullMQ (`jobId` = `event_id`). Redis từ chối thì dòng về `pending`. Quét dòng kẹt mỗi 5 phút enqueue lại dòng `enqueued` quá hạn kiểm.
- Một job mỗi sự kiện chạy mọi consumer đăng ký cho `type` (port `OutboxConsumers`); tất cả xác nhận thì `done`. Một consumer lỗi, hoặc `type` chưa có consumer, thì tăng `attempts` và về `pending` sau 1 phút × 2^(lần − 1), trần 6 giờ; lần thứ 10 thì `failed` kèm log lỗi `outbox.event.failed`. Lần chạy lại gọi mọi consumer với cùng dedup key. Retry nằm ở PostgreSQL, job BullMQ chỉ chạy một lần.
- Giờ so hạn lấy từ `Clock` (ADR 0016). Enum trong DB viết hoa (`PENDING`, `ENQUEUED`, `DONE`, `FAILED`).

**Danh mục sự kiện (MVP):**

| Sự kiện                                | Phát sinh khi                                        | Consumer                                                                          |
| -------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| `ordering.order-placed`                | T2 (COD)                                             | Email "Đặt đơn thành công"                                                        |
| `ordering.order-paid`                  | T3                                                   | Email "Thanh toán thành công"                                                     |
| `ordering.order-cancelled`             | T7, T9, T14 (không gồm T4/T5 — BR-NTF-01)            | Email "Đơn đã huỷ" (Ticket 35); huỷ Vận đơn nếu có (Ticket 33, hiện chỉ T14 phát) |
| `ordering.order-expired`               | T4                                                   | Không gửi email; chỉ thống kê                                                     |
| `ordering.unexpected-payment-received` | Tiền về cho đơn không còn chờ thanh toán (BR-PAY-05) | Email báo tiền sẽ được hoàn; cảnh báo Staff                                       |
| `payments.amount-mismatch`             | BR-PAY-04                                            | Cảnh báo Staff (Cờ `amount_mismatch`)                                             |
| `refunds.refund-requested`             | Tạo yêu cầu Hoàn tiền                                | Cảnh báo Staff                                                                    |
| `refunds.refund-recorded`              | Staff ghi nhận Đã hoàn tiền                          | Email "Hoàn tiền được ghi nhận"                                                   |
| `fulfillment.handover-requested`       | Staff bàn giao (đã có, Ticket 32)                    | `checkout`: tạo Vận đơn GHN, rồi T10 hoặc Cờ `shipment_creation_failed`           |
| `fulfillment.shipment-created`         | GHN tạo xong Vận đơn (đã có, Ticket 32)              | Email "Đơn đang được giao" (Ticket 35; chưa có consumer)                          |
| `fulfillment.shipment-delivered`       | T11 (chưa phát, Ticket 35)                           | Email "Đã giao"                                                                   |
| `fulfillment.returned-to-sender`       | T12 (chưa phát, Ticket 35)                           | Cảnh báo Staff chờ nhận hàng về Kho                                               |
| `fulfillment.shipment-exception`       | BR-SHP-08 (chưa phát, Ticket 35)                     | Cảnh báo Staff (`shipment_exception`)                                             |

Ticket 128 chuyển T11, T12 và gắn Cờ `shipment_exception` nhưng chưa phát ba sự kiện cuối: processor coi sự kiện chưa có consumer là lỗi và thử lại tới `failed`, nên Ticket 35 thêm việc phát cùng consumer email.
| `identity.email-verified` | Email Tài khoản được xác thực (kể cả qua Google) | Không gắn Đơn hàng lịch sử chưa gắn Tài khoản (ADR 0027) |
| `compliance.erasure-step-requested` | Yêu cầu xoá dữ liệu được duyệt (US-1101) | Mỗi module xoá/ẩn danh phần dữ liệu của mình |
| `compliance.erasure-completed` | Mọi bước xoá đã xác nhận | Email xác nhận cho Người mua |
| `identity.email-verification-requested`, `identity.password-reset-requested` | Đăng ký, quên mật khẩu | Email tài khoản |

## 11. Thông báo cho Người mua (email)

Danh sách email, adapter, khử trùng và thời hạn ẩn dữ liệu nằm ở [module notifications](modules/notifications.md#10-adapter-email-và-nhật-ký-gửi). Outbox ở §10 là hạ tầng dùng chung; notifications chỉ là một consumer.

## 12. Job định kỳ

Job chạy bằng BullMQ repeatable job trong worker; mỗi lần chạy giữ một khoá để chỉ một instance chạy cùng lúc, và xử lý theo lô nhỏ, idempotent.

| Job                                                                        | Tần suất                                                | Nguồn                            |
| -------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------- |
| Huỷ đơn `PENDING_PAYMENT` quá 15 phút (T4), giải phóng Giữ hàng            | Mỗi phút                                                | BR-INV-05, T4                    |
| Đối soát Thanh toán treo với VNPay / MoMo                                  | Mỗi 5 phút                                              | BR-PAY-02, T3                    |
| Đối soát trạng thái Vận đơn với GHN                                        | Mỗi 15 phút (dự phòng; webhook là nguồn cập nhật chính) | T11, T12                         |
| Chuyển `DELIVERED` quá 7 ngày, không còn Đổi trả đang mở, sang `COMPLETED` | Mỗi giờ                                                 | T13, BR-REV-01                   |
| Thử lại `shipment_events` chưa áp dụng (`next_attempt_at` tới hạn)         | Mỗi phút                                                | §9.3                             |
| Quét outbox kẹt `enqueued`                                                 | Mỗi 5 phút                                              | ADR 0007                         |
| Xoá token hết hạn/đã dùng (refresh, reset, verify) và Tính thử hết hạn     | Mỗi ngày                                                | [11-database.md](11-database.md) |
| Tính số liệu **bán chạy** 30 ngày                                          | Mỗi đêm                                                 | BR-CAT-12                        |
| Dọn outbox `done` > 90 ngày, ẩn PII `email_logs` > 90 ngày                 | Mỗi ngày                                                | business/06 mục 5                |

Webhook GHN là nguồn cập nhật trạng thái chính; job 15 phút là cơ chế dự phòng, không phải cam kết về quota API hay độ mới trạng thái. Khi truy vấn GHN thất bại, giữ nguyên trạng thái đơn và retry có backoff; sau tối đa 10 lần trong 24 giờ thì cảnh báo đội kỹ thuật. Chỉ áp dụng trạng thái hợp lệ theo vòng đời đơn; trạng thái mâu thuẫn chỉ ghi log. Lỗi kỹ thuật tạm thời không tự tạo Cờ cần xử lý vận đơn.

Cài đặt (Ticket 128): Đối soát GHN là `checkout.reconcile-shipments`, thử lại `shipment_events` là `checkout.apply-shipment-events`; T13 là `checkout.complete-delivered-orders` (Ticket 33); module đăng ký qua port `RecurringJobs` và chạy trên hàng đợi BullMQ của outbox (mỗi hàng đợi chỉ một `process`). Backoff, ngưỡng và log cảnh báo: [modules/fulfillment.md §5.2, §10.1](modules/fulfillment.md#101-các-api-dùng).

## 13. Vai trò của Redis/BullMQ và khi Redis lỗi

PostgreSQL là nguồn dữ liệu duy nhất; Redis chỉ chứa hàng đợi, rate limit và cache. Khi Redis lỗi (ADR 0008):

- API vẫn `ready`; mọi thao tác ghi nghiệp vụ (đặt đơn, nhận IPN) vẫn chạy vì chỉ cần PostgreSQL. Dòng outbox tích lại ở `pending`, inbox ở `processed_at`/`applied_at` null.
- Route có rate limit fail closed với `503`; cache rơi về PostgreSQL.
- Job định kỳ ngừng; khi Redis trở lại, dispatcher và job tiếp tục từ dữ liệu trong PostgreSQL — không mất việc.

## 14. Nguyên tắc tích hợp bên ngoài

- Mỗi bên ngoài là một **adapter** sau một interface trong module sở hữu; domain không import SDK của nhà cung cấp.
- Gọi ra ngoài **không** nằm trong transaction DB. Kết quả ghi lại bằng transaction riêng; việc gọi chạy qua outbox/worker khi không cần trả lời đồng bộ (§10).
- Mọi call có timeout, retry có backoff cho lỗi tạm thời, và idempotency key khi nhà cung cấp hỗ trợ.
- Callback/webhook: xác minh chữ ký → lưu bản ghi sự kiện thô (khử trùng theo mã giao dịch của nhà cung cấp) → trả `200` nhanh → xử lý.
- Sandbox của từng nhà cung cấp dùng cho môi trường dev/staging; go-live cần nghiệm thu sandbox.

| Nhà cung cấp                | Dùng cho                           | Module sở hữu                               |
| --------------------------- | ---------------------------------- | ------------------------------------------- |
| VNPay, MoMo                 | Thanh toán online                  | [`payments`](modules/payments.md)           |
| GHN                         | Phí ship, Vận đơn, trạng thái giao | [`fulfillment`](modules/fulfillment.md)     |
| Email provider (SMTP/API)   | Email giao dịch                    | [`notifications`](modules/notifications.md) |
| Object storage (Cloudinary) | Ảnh Sản phẩm                       | [`catalog`](modules/catalog.md)             |
| Google OAuth                | Đăng nhập Google                   | [`auth`](modules/auth.md)                   |
