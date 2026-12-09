# Module `cart`

> Trạng thái: **Nháp** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../02-modules.md`](../02-modules.md). Nguồn nghiệp vụ: [business/04](../../business/04-business-rules.md) §4 (BR-CRT-*), [business/03](../../business/03-user-stories.md) E2.

## 1. Trách nhiệm

- Sở hữu: Giỏ hàng server-side cho Khách hàng và Khách vãng lai, gộp giỏ khi đăng nhập.
- Không Giữ hàng (BR-INV-03); giá trong giỏ luôn là Giá áp dụng hiện tại (BR-CRT-04).

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.4](../11-database.md#44-cart).

- `carts` — giỏ hàng của Tài khoản hoặc Khách vãng lai
- `cart_items` — dòng giỏ theo Biến thể

## 3. Interface cho module khác

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

Hiện `CartModule` không export gì; chưa module nào gọi vào `cart`. Thiết kế đích:

| Hàm                                  | Dùng bởi                                                                                  | Hiện tại                                                                                                                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lockActiveCart(owner)` → giỏ + dòng | `ordering` (đặt đơn, [ADR 0009](../../adr/0009-cart-row-lock-over-optimistic-version.md)) | Chưa có: `lockActiveCart` là hàm private của `CartService`, chỉ dùng khi sửa giỏ ([Ticket 87](../../../supporting/plan/tasks/todo/87-checkout-locks-and-closes-cart/spec.md)) |
| `markCheckedOut(cartId)`             | `ordering`                                                                                | Chưa có ([Ticket 87](../../../supporting/plan/tasks/todo/87-checkout-locks-and-closes-cart/spec.md))                                                                          |
| `mergeGuestCart(guestToken, userId)` | `identity` sau đăng nhập                                                                  | Client gọi `POST /cart/merge` sau khi đăng nhập; `identity` không gọi                                                                                                         |

Code (task 45): `src/modules/cart/` theo kiến trúc chung, không export gì. `CartService` (đọc/sửa dòng giỏ), `CartMergeService` (gộp giỏ), `CartViewService` (dựng giỏ hiển thị), port `CartRepository`, adapter `PrismaCartRepository`. Tên, SKU, giá đọc qua `CatalogService.getVariantSummaries`, tồn kho qua `InventoryService.getAvailability`. Mọi thao tác sửa giỏ và gộp giỏ chạy trong `TransactionRunner.run()` và khoá `carts` bằng `lockCarts` (ADR 0009; gộp giỏ khoá hai giỏ theo `id` tăng dần).

## 4. API

| Method   | Path                     | Actor    | Ghi chú                                                                                                     |
| -------- | ------------------------ | -------- | ----------------------------------------------------------------------------------------------------------- |
| `GET`    | `/cart`                  | guest    | Đọc hoặc tạo giỏ vãng lai; giá hiện tại, Biến thể hết hàng/`archived` (US-202)                              |
| `POST`   | `/cart/items`            | guest    | Một request quá 10 → `400`; tổng vượt Số lượng bán được hoặc 10 → `409`, giỏ giữ nguyên (BR-CRT-06, US-201) |
| `PATCH`  | `/cart/items/:itemId`    | guest    | `itemId` là id dòng giỏ, không phải `variantId`                                                             |
| `DELETE` | `/cart/items/:itemId`    | guest    |                                                                                                             |
| `POST`   | `/cart/merge`            | customer | Gộp giỏ vãng lai trong header vào giỏ Khách hàng (US-204); thiếu header → `400`                             |
| `GET`    | `/cart/me`               | customer |                                                                                                             |
| `POST`   | `/cart/me/items`         | customer |                                                                                                             |
| `PATCH`  | `/cart/me/items/:itemId` | customer |                                                                                                             |
| `DELETE` | `/cart/me/items/:itemId` | customer |                                                                                                             |

Route `customer` dùng `@AuthorizeAccountType('CUSTOMER')`. Khách vãng lai gửi `sessionId` của giỏ trong header `X-Cart-Session` (Ticket 66, `storefront/controllers/cart-session.decorator.ts`); thiếu header thì Backend tạo giỏ mới với `sessionId` = `randomUUID()` và trả nó trong response. Server lưu `sessionId` nguyên văn ở `carts.session_id` (`VarChar(64)`, unique, `schema.prisma`), không lưu hash ([Ticket 90](../../../supporting/plan/tasks/todo/90-hash-guest-cart-session/spec.md)).

Header không được kiểm: `cart.controller.ts` (`sessionId()`) đọc nguyên giá trị, không kiểm định dạng UUID hay độ dài. Khi giá trị gửi lên không khớp giỏ `ACTIVE` còn hạn nào, `CartService` tạo giỏ mới dùng **chính giá trị đó** làm `session_id`, nên client tự chọn được `sessionId`. Khoảng trống đã biết:

- Chuỗi dài hơn 64 ký tự làm câu `INSERT` thất bại; lỗi Prisma này không thuộc các mã `AllExceptionsFilter` ánh xạ nên trả 500.
- Giá trị trùng `session_id` của một giỏ đã hết hạn, đã gộp hoặc đã đặt đơn vi phạm unique → `P2002` → 409 ([Ticket 71](../../../supporting/plan/tasks/todo/71-expired-guest-cart-session/spec.md)).

## 5. Luồng

### 5.1. Gộp giỏ (BR-CRT-03, US-204)

Một transaction: khoá giỏ vãng lai và giỏ Tài khoản theo `id` tăng dần (ADR 0009) → với mỗi dòng vãng lai, cộng dồn vào giỏ Tài khoản, kẹp `min(tổng, Số lượng bán được, 10)` → giỏ vãng lai `merged` → trả danh sách dòng bị kẹp để báo Người mua.

## 6. Sự kiện

Không phát, không nghe.

## 7. Job

Chưa có job nào. Giỏ vãng lai có `expires_at` = 30 ngày kể từ lần đọc/tạo gần nhất (`CART_TTL_MS`); giỏ quá hạn không được đọc lại nhưng dòng vẫn nằm trong DB (BR-CRT-02; hành vi khi hết hạn: [Ticket 69](../../../supporting/plan/tasks/todo/69-guest-cart-read-extends-ttl/spec.md), [Ticket 71](../../../supporting/plan/tasks/todo/71-expired-guest-cart-session/spec.md)). `CartStatus` chỉ có `ACTIVE`, `CHECKED_OUT`, `MERGED`, không có `expired`.

## 8. Bao phủ

BR-CRT-01–06, BR-INV-03; US-201–204; ADR 0009.

## 9. Câu hỏi mở

- Giỏ Khách hàng có hết hạn không? Business chỉ quy định giỏ vãng lai — đề xuất: không.
