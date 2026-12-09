---
status: todo
pr:
blocked-by: []
---

# `itemId` của giỏ không phải UUID trả 404 hoặc 400, không phải 500

## Yêu cầu

**Blocked by:** —

**Nguồn:** phát hiện ở ticket [59](../done/59-cart-e2e.md).

**Lỗi:** `PATCH /cart/items/not-a-uuid` (vãng lai) trả 500: route `cart/items/:itemId` và `cart/me/items/:itemId` không có `ParseUUIDPipe`, Prisma ném lỗi định dạng UUID và filter chung map thành 500.

**Việc cần làm:** thêm `ParseUUIDPipe` cho `itemId` ở bốn route (PATCH, DELETE của giỏ vãng lai và giỏ Khách hàng), hoặc map lỗi định dạng thành 404 theo quy ước API; cập nhật contract nếu response đổi. Bỏ `it.skip` của case "an itemId that is not a UUID…" trong `test/storefront/cart/cart.e2e-spec.ts` (sửa kỳ vọng nếu chọn 400).

### Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
