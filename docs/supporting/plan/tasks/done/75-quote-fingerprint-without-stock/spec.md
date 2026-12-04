---
status: done
pr: #204
blocked-by: []
---

# Fingerprint của Tính thử không chứa số tồn

**Blocked by:** —

**Nguồn:** phát hiện ở ticket [63](../63-checkout-concurrency-e2e/spec.md). Thiết kế: `docs/canonical/architecture/modules/ordering.md` mục 5.1 (fingerprint = hash của dòng `variant_id`, số lượng, đơn giá, giảm theo dòng, mã Voucher + giảm, phí ship, phương thức, địa chỉ, tổng); BR-ORD-07, BR-INV-06.

**Lỗi:** `CheckoutCalculatorService.calculate` đưa `availableQuantity` và `reservedQuantity` của từng dòng vào `fingerprint`. Mọi biến động tồn của Biến thể (người khác đặt đơn, Staff điều chỉnh) làm **mọi** Tính thử đang mở của Biến thể đó lệch fingerprint, nên `POST /checkout/orders/COD` trả 409 "Price, stock, voucher, or shipping changed" dù vẫn đủ hàng. Ví dụ: tồn 2, năm Khách vãng lai mỗi người Tính thử 1 đơn vị rồi đặt song song: chỉ 1 đơn thành công (kỳ vọng 2).

**Việc cần làm:** bỏ hai trường tồn khỏi giá trị đưa vào `fingerprint` (vẫn kiểm đủ hàng khi đặt đơn, dưới khoá dòng). Thêm unit test: đổi tồn mà vẫn đủ hàng thì fingerprint không đổi; thiếu hàng thì đặt đơn 409 vì thiếu hàng. Bỏ `it.skip` của case "BR-INV-06 many buyers…" trong `test/system/checkout-race.e2e-spec.ts`.

## Tiêu chí nghiệm thu

- [x] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.
