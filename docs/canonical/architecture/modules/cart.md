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

`CartModule` export `CartService`; `checkout` gọi:

| Hàm                                   | Dùng bởi                                                                                  | Hiện tại                                                                                                                                                                                                                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checkOutOrderedItems(userId, items)` | `checkout` (đặt đơn, [ADR 0009](../../adr/0009-cart-row-lock-over-optimistic-version.md)) | Khoá giỏ `ACTIVE` (`FOR UPDATE`), đọc lại, trừ đúng số lượng từng Biến thể đã đặt (về 0 thì xoá dòng), giỏ hết dòng thì `CHECKED_OUT`; không có giỏ, hoặc giỏ vừa bị đóng, thì không ghi ([Ticket 55](../../../supporting/plan/tasks/done/55-checkout-transaction-hardening.md)) |

Module gồm `CartService` (đọc/sửa dòng giỏ), `CartViewService`, port `CartRepository` và adapter `PrismaCartRepository`. Biến thể thêm vào giỏ phải qua `CatalogService.assertVariantSellable` (cùng điều kiện với checkout); tên, SKU, giá đọc qua `CatalogService.getVariantSummaries`, tồn kho qua `InventoryService.getAvailability`. Thao tác sửa giỏ và checkout khoá dòng `carts` theo ADR 0009.

## 4. API

| Method   | Path                     | Actor    | Ghi chú |
| -------- | ------------------------ | -------- | ------- |
| `GET`    | `/cart/me`               | customer |         |
| `POST`   | `/cart/me/items`         | customer |         |
| `PATCH`  | `/cart/me/items/:itemId` | customer |         |
| `DELETE` | `/cart/me/items/:itemId` | customer |         |

Các route `/cart/me*` dùng `@AuthorizeAccountType('CUSTOMER')`; `:itemId` qua `ParseUUIDPipe` (sai định dạng → 400). Giỏ vãng lai (`X-Cart-Session`) và `POST /cart/merge` đã gỡ ở [Ticket 105](../../../supporting/plan/tasks/done/105-remove-guest-checkout.md); chi tiết cũ chỉ còn trong lịch sử ticket 66/69/71/90.

## 5. Luồng

### 5.1. Thao tác Giỏ hàng và checkout

Mỗi thao tác đọc/ghi chỉ truy cập giỏ active thuộc Khách hàng đã đăng nhập đó. Checkout khoá giỏ bằng `SELECT ... FOR UPDATE`, bỏ khỏi giỏ các dòng vừa đặt và chuyển giỏ sang `checked_out` khi hết dòng, cùng transaction tạo Đơn hàng (ADR 0009, Ticket 55); số lượng và trạng thái Biến thể được kiểm lại theo Tính thử, không theo dòng giỏ. Thao tác sửa giỏ đang chờ khoá thấy giỏ đã đóng thì trả `404 Cart not found`; lần sửa sau tạo giỏ mới.

## 6. Sự kiện

Không phát, không nghe.

## 7. Job

Chưa có job nào. Business chưa quy định TTL hay thời hạn lưu Giỏ hàng của Khách hàng; không thêm tự hết hạn, xóa nền hoặc trạng thái `expired` cho tới khi quyết định này được chốt.

## 8. Bao phủ

BR-CRT-01, BR-CRT-04–06, BR-INV-03; US-201–202; ADR 0009, ADR 0027. BR-CRT-02/03 and US-203/204 are retired.

## 9. Câu hỏi mở

- **Chưa chốt:** thời hạn lưu Giỏ hàng của Khách hàng. Không suy diễn thành TTL; cần quyết định riêng trước khi thêm quy tắc hết hạn hoặc xóa.
