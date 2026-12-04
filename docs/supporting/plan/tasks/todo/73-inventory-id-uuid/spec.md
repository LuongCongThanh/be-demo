---
status: todo
pr:
blocked-by: []
---

# `variantId`/`countId` của Tồn kho không phải UUID trả 404 hoặc 400, không phải 500

**Blocked by:** —

**Nguồn:** phát hiện ở ticket [61](../../done/61-inventory-http-e2e/spec.md); cùng loại lỗi với [72](../72-cart-item-id-uuid/spec.md).

**Lỗi:** `GET /admin/inventory/not-a-uuid`, `POST /admin/inventory/not-a-uuid/adjust`, `POST /admin/inventory/not-a-uuid/counts`, `POST /admin/inventory/counts/not-a-uuid/confirm` trả 500: `inventory.controller.ts` không có `ParseUUIDPipe` cho `variantId` và `countId`, Prisma ném lỗi định dạng UUID.

**Việc cần làm:** thêm `ParseUUIDPipe` cho hai param (hoặc map lỗi định dạng thành 404 theo quy ước API), cập nhật contract nếu response đổi. Bỏ `it.skip` của case "a variantId or countId that is not a UUID…" trong `test/admin/inventory/inventory.e2e-spec.ts` (sửa kỳ vọng nếu chọn 400). Nên làm cùng 72 và rà mọi controller còn thiếu `ParseUUIDPipe`.

## Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
