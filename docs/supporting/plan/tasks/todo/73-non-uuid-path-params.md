---
status: todo
pr:
blocked-by: []
---

# `addressId` không phải UUID trả 404 hoặc 400, không phải 500 (gộp 74)

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 74 (cùng module, phạm vi nhỏ).
>
> Tách ngày 2026-12-21: phần `inventory.controller.ts` chuyển sang [Ticket 51](../done/51-order-stock-movements-and-inventory-history.md#phần-gộp-từ-ticket-73-variantid-và-countid-không-phải-uuid) vì 51 sửa cùng controller ([map COD quyết định 15](../../initiatives/five-day-cod-slice/map.md)). Ticket này chỉ còn phần `identity`, không sửa chung file với ticket đang mở nào, nên làm xen giữa được khi chờ review.

**Blocked by:** —

<<<<<<< HEAD
**Nguồn:** phát hiện ở ticket [62](../done/62-identity-e2e-gaps.md); cùng loại lỗi với [72](105-remove-guest-checkout.md) và phần inventory ở [51](../done/51-order-stock-movements-and-inventory-history.md).
=======
**Nguồn:** phát hiện ở ticket [61](../done/61-inventory-http-e2e.md); cùng loại lỗi với [72](../done/105-remove-guest-checkout.md).
>>>>>>> 8765898 (docs(plan): close ticket 105 and move it to done (105))

**Lỗi:** `PATCH /me/addresses/not-a-uuid` và `DELETE /me/addresses/not-a-uuid` trả 500: `me.controller.ts` không có `ParseUUIDPipe` cho `addressId`.

**Việc cần làm:** thêm `ParseUUIDPipe` (hoặc map lỗi định dạng thành 404 theo quy ước API), cập nhật contract nếu response đổi. Bỏ `it.skip` của case "an addressId that is not a UUID…" trong `test/storefront/user-profile/me-addresses.e2e-spec.ts`. Chọn 404 hay 400 thống nhất với 51 và 72; ticket nào làm trước thì chốt, ticket sau theo.

### Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
<<<<<<< HEAD
=======

### Phần gộp từ Ticket 74: `addressId` không phải UUID trả 404 hoặc 400, không phải 500

**Blocked by:** —

**Nguồn:** phát hiện ở ticket [62](../done/62-identity-e2e-gaps.md); cùng loại lỗi với [72](../done/105-remove-guest-checkout.md) và [73](73-non-uuid-path-params.md).

**Lỗi:** `PATCH /me/addresses/not-a-uuid` và `DELETE /me/addresses/not-a-uuid` trả 500: `me.controller.ts` không có `ParseUUIDPipe` cho `addressId`.

**Việc cần làm:** thêm `ParseUUIDPipe` (hoặc map lỗi định dạng thành 404 theo quy ước API), cập nhật contract nếu response đổi. Bỏ `it.skip` của case "an addressId that is not a UUID…" trong `test/storefront/user-profile/me-addresses.e2e-spec.ts`. Nên làm một lần cùng 72, 73 và rà mọi controller còn thiếu `ParseUUIDPipe`.

#### Tiêu chí nghiệm thu

- [ ] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
>>>>>>> 8765898 (docs(plan): close ticket 105 and move it to done (105))
