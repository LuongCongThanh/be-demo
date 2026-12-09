---
status: wontfix
pr:
blocked-by: []
---

# Lưu hash của `sessionId` giỏ vãng lai, không lưu nguyên văn

## Yêu cầu

**Quyết định (2026-12-09): không làm.** [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ Giỏ hàng vãng lai và BR-CRT-02; [Ticket 105](../todo/105-remove-guest-checkout.md) gỡ toàn bộ code giỏ vãng lai, nên lỗi này không còn chỗ để xảy ra. Nội dung dưới đây giữ lại để tham khảo.

**Blocked by:** —

**Nguồn:** Ticket 85 phát hiện tài liệu ghi "server chỉ lưu hash" ([11-database.md §4.4](../../../../canonical/architecture/11-database.md#carts), cột `guest_token_hash`) nhưng code lưu nguyên văn.

### Vấn đề

`sessionId` là thứ duy nhất chứng minh quyền với giỏ vãng lai (header `X-Cart-Session`, Ticket 66). Ai đọc được bảng `carts` (bản sao lưu, log truy vấn, quyền đọc DB) là dùng được giỏ của người khác.

- `prisma/schema/schema.prisma:283`: `sessionId String? @unique @map("session_id") @db.VarChar(64)`, lưu nguyên văn.
- `cart/application/cart.service.ts:57-58`: tạo giỏ với `randomUUID()` và ghi thẳng giá trị đó.
- `cart/infrastructure/prisma-cart.repository.ts:25-27` (`findActiveGuest`) và `:36-37` (`createGuest`): so và ghi `session_id` bằng giá trị client gửi.
- `cart/domain/cart-view.ts:35`: response trả `cart.sessionId` đọc từ DB.

Token khác trong repo đã lưu hash: `identity/auth/application/token.service.ts:40` (`sha256` hex).

### Hành vi mong đợi

- `carts.session_id` lưu `sha256(sessionId)` dạng hex (64 ký tự, vừa `VarChar(64)`). Tra cứu hash giá trị header rồi so.
- Response giỏ vãng lai vẫn trả `sessionId` nguyên văn mà client đang giữ (giá trị vừa tạo, hoặc giá trị lấy từ header), không trả hash. API Contract không đổi.
- Migration hash mọi `session_id` hiện có ngay trong DB (`encode(sha256(session_id::bytea), 'hex')`), để client đang giữ giá trị cũ vẫn mở được giỏ của mình. Chạy được lại không hỏng dữ liệu (chỉ hash dòng chưa phải hash, hoặc đánh dấu bằng phiên bản migration).
- Tên cột: giữ `session_id` hoặc đổi thành `session_id_hash`; chọn trong `plan.md`. Đổi tên thì sửa [11-database.md §7](../../../../canonical/architecture/11-database.md#7-schema-hiện-tại-khác-mục-tiêu) và [modules/cart.md](../../../../canonical/architecture/modules/cart.md) §4.

### Việc cần làm

- [ ] Hàm hash dùng chung với `token.service.ts`, hoặc một hàm thuần ở `cart/domain`; không thêm I/O.
- [ ] `CartService`, `CartMergeService` và repository hash `sessionId` trước khi tra cứu hay ghi; `CartView` nhận `sessionId` nguyên văn từ service.
- [ ] Migration hash dòng hiện có.
- [ ] Sửa [modules/cart.md](../../../../canonical/architecture/modules/cart.md) §4 ("lưu `sessionId` nguyên văn") và [11-database.md §7](../../../../canonical/architecture/11-database.md#7-schema-hiện-tại-khác-mục-tiêu).

### Tiêu chí hoàn tất

- [ ] Không còn dòng `carts` nào có `session_id` bằng giá trị client gửi.
- [ ] Giỏ tạo trước migration vẫn đọc, sửa, gộp được bằng `sessionId` cũ.
- [ ] Response và Swagger không đổi; `openapi:write` diff rỗng.
- [ ] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt.

### Ngoài phạm vi

- Backend tạo giỏ mới với `sessionId` do client tự chọn khi không tìm thấy giỏ (`cart.service.ts:63`), và giỏ hết hạn trả `409`: [Ticket 71](71-expired-guest-cart-session.md).
- Gia hạn 30 ngày khi đọc: [Ticket 69](69-guest-cart-read-extends-ttl.md).
- Đổi header sang cookie.

### Cách kiểm thử

Theo [testing/strategy.md](../../../../canonical/testing/strategy.md):

- Unit domain: hàm hash cho kết quả ổn định, 64 ký tự hex.
- Unit application: `CartService` với fake `CartRepository` nhận hash, không nhận giá trị nguyên văn; `CartView` trả giá trị nguyên văn.
- API (`test/storefront/cart/cart.e2e-spec.ts`): tạo giỏ, đọc `carts.session_id` trong DB, kiểm bằng `sha256(sessionId)` và khác `sessionId`; đọc lại bằng header vẫn ra đúng giỏ; `POST /cart/merge` vẫn chạy. Sửa chỗ test đang lọc `carts` theo `sessionId` nguyên văn.
- Integration DB (`test/system/`): theo mẫu `catalog/category-locale-migration.e2e-spec.ts`, chạy migration tới trước migration mới, chèn giỏ có `session_id` nguyên văn, áp migration, rồi gọi API bằng giá trị cũ.
