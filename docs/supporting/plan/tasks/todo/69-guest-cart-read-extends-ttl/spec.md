---
status: todo
pr:
blocked-by: []
---

# Đọc giỏ vãng lai phải gia hạn 30 ngày

**Blocked by:** —

> Ghi chú 2026-12-09: [ADR 0027](../../../../../canonical/adr/0027-customer-account-required-to-buy.md) bỏ giỏ vãng lai và BR-CRT-02. Ticket này sẽ chuyển sang `tasks/wontfix/` theo [Ticket 105](../105-remove-guest-checkout.md).

**Nguồn:** BR-CRT-02, `cart.model.ts` ("Giỏ Khách vãng lai sống 30 ngày kể từ lần đọc/tạo gần nhất"). Phát hiện ở ticket [59](../../done/59-cart-e2e/spec.md).

**Lỗi:** `GET /cart` với `X-Cart-Session` của giỏ còn hạn trả đúng giỏ nhưng không đổi `expires_at`.

**Việc cần làm:** `getGuestCart` (và các thao tác trên giỏ vãng lai) đặt `expires_at = now + 30 ngày`. Bỏ `it.skip` của case "BR-CRT-02: GET /cart without the header…" trong `test/storefront/cart/cart.e2e-spec.ts`.

## Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
