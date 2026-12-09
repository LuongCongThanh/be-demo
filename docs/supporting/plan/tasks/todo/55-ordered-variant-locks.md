---
status: todo
pr:
blocked-by: []
---

# Khoá Biến thể theo thứ tự cố định khi sửa Giá khuyến mãi

## Yêu cầu

**What to build:** Sửa Giá khuyến mãi và đặt đơn cùng khoá các dòng `product_variants` theo cùng một thứ tự, để hai giao dịch không chờ nhau thành deadlock.

**Blocked by:** —

**Nguồn:** lỗi có từ trước, ghi trong report task 46 (2026-11-29). `PrismaSalePriceRepository.lockVariants` (`src/modules/catalog/pricing/infrastructure/prisma-sale-price.repository.ts`) chạy `SELECT … FOR UPDATE` không có `ORDER BY id`, trong khi checkout khoá theo thứ tự id. Kế hoạch phát hành của workspace xếp việc này vào Phase 1, vì checkout COD của Phase 2 chạy song song với thao tác giá trên Back-office.

### Phạm vi

- [ ] `lockVariants` khoá theo `ORDER BY id`, cùng thứ tự với checkout.
- [ ] Rà mọi chỗ khác dùng `FOR UPDATE` trên `product_variants` hoặc `inventory_levels`; chỗ nào khoá nhiều dòng thì cũng theo `ORDER BY id`. Ghi danh sách đã rà trong report.
- [ ] Test integration trên Postgres thật: sửa Giá khuyến mãi của hai Biến thể song song với đặt đơn chứa hai Biến thể đó theo thứ tự ngược, không phát sinh deadlock.
- [ ] Hành vi và Swagger không đổi.
