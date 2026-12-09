---
status: todo
pr:
blocked-by: []
---

# Giỏ vãng lai hết hạn trả giỏ trống mới thay vì 409

**Blocked by:** —

> Ghi chú 2026-12-09: [ADR 0027](../../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ giỏ vãng lai và BR-CRT-02. Ticket này sẽ chuyển sang `tasks/wontfix/` theo [Ticket 105](../105-remove-guest-checkout.md).

**Nguồn:** BR-CRT-02. Phát hiện ở ticket [59](../../done/59-cart-e2e/spec.md).

**Lỗi:** `GET /cart` với `sessionId` của giỏ đã hết hạn trả 409: `ensureGuestCart` tạo giỏ mới với **cùng** `sessionId`, đụng unique `carts.session_id` của giỏ cũ.

**Việc cần làm:** giỏ hết hạn (hoặc đã gộp) thì dùng `sessionId` mới, hoặc làm mới giỏ cũ; quyết định cách nào và ghi lý do. Bỏ `it.skip` của case "BR-CRT-02: an expired cart session…" trong `test/storefront/cart/cart.e2e-spec.ts`.

## Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
