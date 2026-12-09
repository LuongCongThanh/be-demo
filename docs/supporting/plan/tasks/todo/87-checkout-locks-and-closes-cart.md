---
status: todo
pr:
blocked-by: []
---

# Checkout khoá giỏ và đóng giỏ sau khi đặt đơn

## Yêu cầu

**Blocked by:** —

**Nguồn:** [ADR 0009](../../../../canonical/adr/0009-cart-row-lock-over-optimistic-version.md); phát hiện khi rà tài liệu (Ticket 85).

### Vấn đề

ADR 0009, `architecture/04-data-consistency.md` và `architecture/modules/ordering.md` viết rằng checkout khoá dòng `carts` rồi đặt giỏ sang `CHECKED_OUT`. Code làm khác:

- `checkout/application/place-cod-order.service.ts:57` chỉ khoá quote.
- `lockActiveCart` là hàm private của `CartService`, chỉ dùng khi sửa giỏ. `CartModule` không export gì cho checkout.
- Không có chỗ nào đặt `CartStatus.CHECKED_OUT`. Sau khi đặt đơn, giỏ vẫn `ACTIVE` và còn đủ dòng.

Hệ quả cần xác nhận: người mua có thể sửa giỏ trong lúc đặt đơn, và sau khi đặt đơn vẫn thấy giỏ cũ.

### Việc cần làm

- [ ] Viết e2e tái hiện: đặt đơn COD xong, đọc lại giỏ. Kỳ vọng theo ADR 0009 là giỏ không còn `ACTIVE`.
- [ ] Checkout khoá dòng `carts` theo thứ tự khoá ở ADR 0009, trong cùng transaction đặt đơn, rồi đặt `CHECKED_OUT`.
- [ ] Test đồng thời: sửa giỏ và đặt đơn cùng lúc không làm đơn lệch với quote.
- [ ] Nếu quyết định khác ADR 0009 (ví dụ chỉ dựa vào quote), viết ADR mới thay ADR 0009 thay vì sửa code.
- [ ] Bỏ phần "partial" của ADR 0009 khi xong.
