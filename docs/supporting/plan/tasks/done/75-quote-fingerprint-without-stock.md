---
status: done
pr: #204
blocked-by: []
---

# Fingerprint của Tính thử không chứa số tồn

## Yêu cầu

**Blocked by:** —

**Nguồn:** phát hiện ở ticket [63](63-checkout-concurrency-e2e.md). Thiết kế: `docs/canonical/architecture/modules/ordering.md` mục 5.1 (fingerprint = hash của dòng `variant_id`, số lượng, đơn giá, giảm theo dòng, mã Voucher + giảm, phí ship, phương thức, địa chỉ, tổng); BR-ORD-07, BR-INV-06.

**Lỗi:** `CheckoutCalculatorService.calculate` đưa `availableQuantity` và `reservedQuantity` của từng dòng vào `fingerprint`. Mọi biến động tồn của Biến thể (người khác đặt đơn, Staff điều chỉnh) làm **mọi** Tính thử đang mở của Biến thể đó lệch fingerprint, nên `POST /checkout/orders/COD` trả 409 "Price, stock, voucher, or shipping changed" dù vẫn đủ hàng. Ví dụ: tồn 2, năm Khách vãng lai mỗi người Tính thử 1 đơn vị rồi đặt song song: chỉ 1 đơn thành công (kỳ vọng 2).

**Việc cần làm:** bỏ hai trường tồn khỏi giá trị đưa vào `fingerprint` (vẫn kiểm đủ hàng khi đặt đơn, dưới khoá dòng). Thêm unit test: đổi tồn mà vẫn đủ hàng thì fingerprint không đổi; thiếu hàng thì đặt đơn 409 vì thiếu hàng. Bỏ `it.skip` của case "BR-INV-06 many buyers…" trong `test/system/checkout-race.e2e-spec.ts`.

### Tiêu chí nghiệm thu

- [x] Case e2e trên đạt; `npm run lint`, `typecheck`, `test`, `test:e2e` đạt.

## Kết quả

### Report: 75 Fingerprint của Tính thử không chứa số tồn (`report.md`)

#### Đã làm

- `CheckoutCalculatorService.calculate`: fingerprint tính trên các dòng đã bỏ `availableQuantity`, `reservedQuantity` (hàm `withoutStock`). Hai trường vẫn có trong kết quả tính và response Tính thử. Kiểm đủ hàng không đổi: thiếu hàng lúc Tính thử là 400, lúc đặt đơn là 409 dưới khoá dòng tồn kho. Khớp thiết kế `docs/canonical/architecture/modules/ordering.md` mục 5.1 (không có số tồn trong fingerprint); không đổi tài liệu.
- Hệ quả khi triển khai: quote đang mở tạo trước bản này có fingerprint cũ, nên đặt đơn bằng quote đó trả 409 một lần (Người mua Tính thử lại). Quote hết hạn sau 15 phút.

#### Kiểm tra

- Unit (`src/modules/checkout/application/checkout.spec.ts`), mới:
  - "keeps the quote valid when stock changes but still covers the order": tồn 4 → 3, đơn 2 vẫn đặt được.
  - "rejects placement with 409 when stock fell below the quoted quantity": tồn còn 1, đặt 2 → 409, không ghi đơn, không trừ tồn.
  - "gives the same fingerprint for the same quote whatever the stock level".
- E2e: bỏ `it.skip` của "BR-INV-06 many buyers: stock 2, five quotes placed together: exactly two orders; stock 0, never negative" (`test/system/checkout-race.e2e-spec.ts`); chạy 5 lần liên tiếp, cả 5 lần `6 passed`. Các ca quote lỗi thời trong `checkout.e2e-spec.ts` (tồn giảm dưới số lượng quote → 409) vẫn đạt.
- `npm run lint`, `typecheck`, `test` (57 file, 459 test), `test:e2e` (40 file, 302 test đạt, 8 skip còn lại thuộc task 69–74, 76) đạt.
