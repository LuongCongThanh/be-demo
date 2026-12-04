# Report: 75 Fingerprint của Tính thử không chứa số tồn

## Đã làm

- `CheckoutCalculatorService.calculate`: fingerprint tính trên các dòng đã bỏ `availableQuantity`, `reservedQuantity` (hàm `withoutStock`). Hai trường vẫn có trong kết quả tính và response Tính thử. Kiểm đủ hàng không đổi: thiếu hàng lúc Tính thử là 400, lúc đặt đơn là 409 dưới khoá dòng tồn kho. Khớp thiết kế `docs/canonical/architecture/modules/ordering.md` mục 5.1 (không có số tồn trong fingerprint); không đổi tài liệu.
- Hệ quả khi triển khai: quote đang mở tạo trước bản này có fingerprint cũ, nên đặt đơn bằng quote đó trả 409 một lần (Người mua Tính thử lại). Quote hết hạn sau 15 phút.

## Kiểm tra

- Unit (`src/modules/checkout/application/checkout.spec.ts`), mới:
  - "keeps the quote valid when stock changes but still covers the order": tồn 4 → 3, đơn 2 vẫn đặt được.
  - "rejects placement with 409 when stock fell below the quoted quantity": tồn còn 1, đặt 2 → 409, không ghi đơn, không trừ tồn.
  - "gives the same fingerprint for the same quote whatever the stock level".
- E2e: bỏ `it.skip` của "BR-INV-06 many buyers: stock 2, five quotes placed together: exactly two orders; stock 0, never negative" (`test/system/checkout-race.e2e-spec.ts`); chạy 5 lần liên tiếp, cả 5 lần `6 passed`. Các ca quote lỗi thời trong `checkout.e2e-spec.ts` (tồn giảm dưới số lượng quote → 409) vẫn đạt.
- `npm run lint`, `typecheck`, `test` (57 file, 459 test), `test:e2e` (40 file, 302 test đạt, 8 skip còn lại thuộc task 69–74, 76) đạt.
