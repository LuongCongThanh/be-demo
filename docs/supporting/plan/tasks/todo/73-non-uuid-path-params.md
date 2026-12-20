---
status: todo
pr:
blocked-by: []
---

# Tham số đường dẫn không phải UUID trả 404 hoặc 400, không phải 500

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 74 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 73 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**Blocked by:** —

**Nguồn:** phát hiện ở ticket [61](../done/61-inventory-http-e2e.md); cùng loại lỗi với [72](105-remove-guest-checkout.md).

**Lỗi:** `GET /admin/inventory/not-a-uuid`, `POST /admin/inventory/not-a-uuid/adjust`, `POST /admin/inventory/not-a-uuid/counts`, `POST /admin/inventory/counts/not-a-uuid/confirm` trả 500: `inventory.controller.ts` không có `ParseUUIDPipe` cho `variantId` và `countId`, Prisma ném lỗi định dạng UUID.

**Việc cần làm:** thêm `ParseUUIDPipe` cho hai param (hoặc map lỗi định dạng thành 404 theo quy ước API), cập nhật contract nếu response đổi. Bỏ `it.skip` của case "a variantId or countId that is not a UUID…" trong `test/admin/inventory/inventory.e2e-spec.ts` (sửa kỳ vọng nếu chọn 400). Nên làm cùng 72 và rà mọi controller còn thiếu `ParseUUIDPipe`.

### Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

### Phần gộp từ Ticket 74: `addressId` không phải UUID trả 404 hoặc 400, không phải 500

**Blocked by:** —

**Nguồn:** phát hiện ở ticket [62](../done/62-identity-e2e-gaps.md); cùng loại lỗi với [72](105-remove-guest-checkout.md) và [73](73-non-uuid-path-params.md).

**Lỗi:** `PATCH /me/addresses/not-a-uuid` và `DELETE /me/addresses/not-a-uuid` trả 500: `me.controller.ts` không có `ParseUUIDPipe` cho `addressId`.

**Việc cần làm:** thêm `ParseUUIDPipe` (hoặc map lỗi định dạng thành 404 theo quy ước API), cập nhật contract nếu response đổi. Bỏ `it.skip` của case "an addressId that is not a UUID…" trong `test/storefront/user-profile/me-addresses.e2e-spec.ts`. Nên làm một lần cùng 72, 73 và rà mọi controller còn thiếu `ParseUUIDPipe`.

#### Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
