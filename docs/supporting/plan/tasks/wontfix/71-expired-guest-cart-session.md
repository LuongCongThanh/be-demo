---
status: wontfix
pr:
blocked-by: []
---

# Giỏ vãng lai hết hạn trả giỏ trống mới thay vì 409

## Yêu cầu

**Quyết định (2026-12-09): không làm.** [ADR 0027](../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ Giỏ hàng vãng lai và BR-CRT-02; [Ticket 105](../todo/105-remove-guest-checkout.md) gỡ toàn bộ code giỏ vãng lai, nên lỗi này không còn chỗ để xảy ra. Nội dung dưới đây giữ lại để tham khảo.

**Blocked by:** —

**Nguồn:** BR-CRT-02. Phát hiện ở ticket [59](../done/59-cart-e2e.md).

**Lỗi:** `GET /cart` với `sessionId` của giỏ đã hết hạn trả 409: `ensureGuestCart` tạo giỏ mới với **cùng** `sessionId`, đụng unique `carts.session_id` của giỏ cũ.

**Việc cần làm:** giỏ hết hạn (hoặc đã gộp) thì dùng `sessionId` mới, hoặc làm mới giỏ cũ; quyết định cách nào và ghi lý do. Bỏ `it.skip` của case "BR-CRT-02: an expired cart session…" trong `test/storefront/cart/cart.e2e-spec.ts`.

### Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
