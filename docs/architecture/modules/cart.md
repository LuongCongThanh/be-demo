# Module `cart`

> Trạng thái: **Bản nháp cho tái cấu trúc** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../02-modules.md`](../02-modules.md). Nguồn nghiệp vụ: [business/04](../../business/04-business-rules.md) §4 (BR-CRT-*), [business/03](../../business/03-user-stories.md) E2.

## 1. Trách nhiệm

- Sở hữu: Giỏ hàng server-side cho Khách hàng và Khách vãng lai, gộp giỏ khi đăng nhập.
- Không Giữ hàng (BR-INV-03); giá trong giỏ luôn là Giá áp dụng hiện tại (BR-CRT-04).

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.4](../11-database.md#44-cart).

- `carts` — giỏ hàng của Tài khoản hoặc Khách vãng lai
- `cart_items` — dòng giỏ theo Biến thể

## 3. Interface cho module khác

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` (có từ task 39) và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

| Hàm                                  | Dùng bởi                                                                                  |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `lockActiveCart(owner)` → giỏ + dòng | `ordering` (đặt đơn, [ADR 0009](../../adr/0009-cart-row-lock-over-optimistic-version.md)) |
| `markCheckedOut(cartId)`             | `ordering`                                                                                |
| `mergeGuestCart(guestToken, userId)` | `identity` sau đăng nhập                                                                  |

Code (task 45): `src/modules/cart/` theo kiến trúc chung, không export gì. `CartService` (đọc/sửa dòng giỏ), `CartMergeService` (gộp giỏ), `CartViewService` (dựng giỏ hiển thị), port `CartRepository`, adapter `PrismaCartRepository`. Tên, SKU, giá đọc qua `CatalogService.getVariantSummaries`, tồn kho qua `InventoryService.getAvailability`. Mọi thao tác sửa giỏ và gộp giỏ chạy trong `TransactionRunner.run()` và khoá `carts` bằng `lockCarts` (ADR 0009; gộp giỏ khoá hai giỏ theo `id` tăng dần).

## 4. API

| Method         | Path                     | Actor           | Ghi chú                                                         |
| -------------- | ------------------------ | --------------- | --------------------------------------------------------------- |
| `GET`          | `/cart`                  | guest, customer | Giá hiện tại, cờ đổi giá, Biến thể hết hàng/`archived` (US-202) |
| `POST`         | `/cart/items`            | guest, customer | Kẹp theo Số lượng bán được và 10 (US-201)                       |
| `PATCH/DELETE` | `/cart/items/:variantId` | guest, customer |                                                                 |

Khách vãng lai nhận cookie `HttpOnly` chứa token giỏ ở lần ghi đầu tiên; server chỉ lưu hash.

## 5. Luồng

### 5.1. Gộp giỏ (BR-CRT-03, US-204)

Một transaction: khoá giỏ vãng lai và giỏ Tài khoản theo `id` tăng dần (ADR 0009) → với mỗi dòng vãng lai, cộng dồn vào giỏ Tài khoản, kẹp `min(tổng, Số lượng bán được, 10)` → giỏ vãng lai `merged` → trả danh sách dòng bị kẹp để báo Người mua.

## 6. Sự kiện

Không phát, không nghe.

## 7. Job

| Job                  | Tần suất | Hành vi                                                                                                           |
| -------------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| Hết hạn giỏ vãng lai | Mỗi ngày | Giỏ vãng lai (`guest_token_hash` khác null) có `last_activity_at` quá 30 ngày → `expired`, xoá sau đó (BR-CRT-02) |

## 8. Bao phủ

BR-CRT-01–05, BR-INV-03; US-201–204; ADR 0009.

## 9. Câu hỏi mở

- Giỏ Khách hàng có hết hạn không? Business chỉ quy định giỏ vãng lai — đề xuất: không.
