# Module `cart`

> Trạng thái: **Nháp** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../01-system.md`](../01-system.md). Nguồn nghiệp vụ: [business/04](../../business/04-business-rules.md) §4 (BR-CRT-*), [business/03](../../business/03-user-stories.md) E2.

## 1. Trách nhiệm

- Sở hữu (mục tiêu): Giỏ hàng server-side của Khách hàng đã đăng nhập.
- Không Giữ hàng (BR-INV-03); giá trong giỏ luôn là Giá áp dụng hiện tại (BR-CRT-04).

## 2. Mô hình

Chi tiết cột, ràng buộc, enum: [`../11-database.md` §4.4](../11-database.md#44-cart).

- `carts` — giỏ hàng thuộc một Tài khoản Khách hàng
- `cart_items` — dòng giỏ theo Biến thể

## 3. Interface cho module khác

Hàm không nhận `tx`: caller bọc lời gọi trong `TransactionRunner.run()` và adapter của module này tự nhập vào giao dịch đang mở ([module-architecture-conventions.md §6](../../conventions/module-architecture-conventions.md#6-transaction)).

Hiện `CartModule` không export gì; chưa module nào gọi vào `cart`. Thiết kế đích:

| Hàm                                  | Dùng bởi                                                                                  | Hiện tại                                                                                                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lockActiveCart(owner)` → giỏ + dòng | `ordering` (đặt đơn, [ADR 0009](../../adr/0009-cart-row-lock-over-optimistic-version.md)) | Chưa có: `lockActiveCart` là hàm private của `CartService`, chỉ dùng khi sửa giỏ ([Ticket 55 (gộp 87)](../../../supporting/plan/tasks/todo/55-checkout-transaction-hardening.md)) |
| `markCheckedOut(cartId)`             | `ordering`                                                                                | Chưa có ([Ticket 55 (gộp 87)](../../../supporting/plan/tasks/todo/55-checkout-transaction-hardening.md))                                                                          |

Code hiện tại (task 45) vẫn có `CartMergeService` và các nhánh giỏ vãng lai; [Ticket 105](../../../supporting/plan/tasks/todo/105-remove-guest-checkout.md) sẽ gỡ chúng. Thiết kế mục tiêu giữ `CartService` (đọc/sửa dòng giỏ), `CartViewService`, port `CartRepository` và adapter `PrismaCartRepository`. Tên, SKU, giá đọc qua `CatalogService.getVariantSummaries`, tồn kho qua `InventoryService.getAvailability`. Thao tác sửa giỏ và checkout khoá dòng `carts` theo ADR 0009.

## 4. API

| Method   | Path                     | Actor    | Ghi chú |
| -------- | ------------------------ | -------- | ------- |
| `GET`    | `/cart/me`               | customer |         |
| `POST`   | `/cart/me/items`         | customer |         |
| `PATCH`  | `/cart/me/items/:itemId` | customer |         |
| `DELETE` | `/cart/me/items/:itemId` | customer |         |

Các route `/cart/me*` mục tiêu dùng `@AuthorizeAccountType('CUSTOMER')`. Hiện source vẫn có các route giỏ vãng lai qua `X-Cart-Session`; Ticket 105 gỡ chúng và giữ các route `/cart/me*` hiện có. Các lỗi/chi tiết triển khai được giữ trong lịch sử ticket 66/69/71/90, không còn là hợp đồng mục tiêu.

## 5. Luồng

### 5.1. Thao tác Giỏ hàng và checkout

Mỗi thao tác đọc/ghi chỉ truy cập giỏ active thuộc Khách hàng đã đăng nhập đó. Checkout khoá giỏ bằng `SELECT ... FOR UPDATE`, xác nhận số lượng/trạng thái sản phẩm và chuyển giỏ sang `checked_out` cùng transaction tạo Đơn hàng (ADR 0009, Ticket 87).

## 6. Sự kiện

Không phát, không nghe.

## 7. Job

Chưa có job nào. Business chưa quy định TTL hay thời hạn lưu Giỏ hàng của Khách hàng; không thêm tự hết hạn, xóa nền hoặc trạng thái `expired` cho tới khi quyết định này được chốt. Source hiện tại còn TTL cho giỏ vãng lai; Ticket 105 gỡ hành vi đó cùng luồng giỏ vãng lai.

## 8. Bao phủ

BR-CRT-01, BR-CRT-04–06, BR-INV-03; US-201–202; ADR 0009, ADR 0027. BR-CRT-02/03 and US-203/204 are retired.

## 9. Câu hỏi mở

- **Chưa chốt:** thời hạn lưu Giỏ hàng của Khách hàng. Không suy diễn thành TTL; cần quyết định riêng trước khi thêm quy tắc hết hạn hoặc xóa.
