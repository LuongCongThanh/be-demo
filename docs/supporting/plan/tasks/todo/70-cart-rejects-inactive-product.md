---
status: todo
pr:
blocked-by:
  - 105-remove-guest-checkout
---

# Giỏ từ chối Biến thể của Sản phẩm không đang bán

## Yêu cầu

**Blocked by:** 105-remove-guest-checkout

**Nguồn:** BR-CAT-07 (chỉ Sản phẩm `ACTIVE` hiện và mua được). Phát hiện ở ticket [59](../done/59-cart-e2e.md).

**Lỗi:** `POST /cart/items` với Biến thể `ACTIVE` của Sản phẩm `DRAFT` trả 201 và thêm dòng vào giỏ; kỳ vọng 404 như Biến thể `ARCHIVED`. `CartService.addItem` chỉ kiểm `variant.status`.

**Việc cần làm:** điều kiện "mua được" của Biến thể gồm cả trạng thái Sản phẩm (trong `CatalogService.getVariantSummaries` hoặc nơi giỏ hỏi). Bỏ `it.skip` của case "availability…" trong `test/storefront/cart/cart.e2e-spec.ts`. Ticket 105 gỡ luồng gộp giỏ nên không kiểm thử hoặc sửa hành vi gộp.

### Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
