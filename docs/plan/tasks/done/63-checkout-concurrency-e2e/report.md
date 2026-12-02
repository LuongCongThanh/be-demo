# Report: 63 e2e đồng thời và quote lỗi thời cho đặt đơn COD

Theo quy ước của ticket 58. Mỗi lần bị từ chối, test kiểm số đơn, `inventory.quantity`, `awaiting_dispatch_items` (và `used_count`, `voucher_usages` ở case Voucher) không đổi.

## Đồng thời (`test/system/checkout-race.e2e-spec.ts`)

| Case                                                                                                                     | Kết quả                     |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| BR-INV-06 đơn vị cuối: tồn 1, hai quote, đặt song song → 201 và 409; tồn 0, một đơn, một dòng Hàng chờ xuất              | đạt                         |
| BR-INV-06 nhiều người: tồn 2, năm quote song song → đúng hai đơn                                                         | skip: chỉ một đơn (task 75) |
| Một quote, hai Idempotency-Key, song song → một đơn, còn lại 409; tồn trừ một lần                                        | đạt                         |
| Một Idempotency-Key, năm request song song → một đơn, tồn trừ một lần; mọi 201 cùng body; 409 chỉ "still processing"     | đạt                         |
| BR-VCH-04 lượt cuối: `totalLimit` 1, hai người mua khác số điện thoại → 201 và 409; `used_count` 1, một `voucher_usages` | đạt                         |
| BR-VCH-07: `perBuyerLimit` 1, cùng số điện thoại → một đơn                                                               | đạt                         |

Hai case Voucher cho mỗi người mua một Biến thể riêng: nếu dùng chung một Biến thể, request thứ hai có thể bị 409 vì lỗi fingerprint của task 75 chứ không phải vì giới hạn Voucher, và test sẽ không chứng minh được gì về Voucher.

Ổn định: `npx vitest run --config ./vitest.config.e2e.ts test/system/checkout-race.e2e-spec.ts` chạy 10 lần liên tiếp, cả 10 lần `5 passed | 1 skipped`.

## Quote lỗi thời (thêm vào `test/storefront/checkout/checkout.e2e-spec.ts`)

| Case                                                                                         | Kết quả |
| -------------------------------------------------------------------------------------------- | ------- |
| Tồn giảm dưới số lượng quote (`POST /admin/inventory/:variantId/adjust`) → 409               | đạt     |
| Giá khuyến mãi bắt đầu sau quote → 409; quote mới, đơn 201 với `unit_price` = giá khuyến mãi | đạt     |
| Biến thể `ARCHIVED` sau quote → 409                                                          | đạt     |
| Quote hết hạn → 409                                                                          | đạt     |
| Khách hàng B dùng quote của A → 403; quote lạ → 404                                          | đạt     |

## Lỗi tìm thấy

| Task                                                        | Tình huống                                                           | Thực tế                                                           | Đúng              |
| ----------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------- |
| [75](../../todo/75-quote-fingerprint-without-stock/spec.md) | Tồn 2, năm Khách vãng lai mỗi người quote 1 đơn vị rồi đặt song song | 1 đơn; 4 request 409 "Price, stock, voucher, or shipping changed" | 2 đơn (BR-INV-06) |

Nguyên nhân: `CheckoutCalculatorService` đưa `availableQuantity` và `reservedQuantity` của từng dòng vào `fingerprint`, nên mọi biến động tồn làm mọi quote đang mở của Biến thể đó lỗi thời, dù vẫn đủ hàng. Thiết kế (`ordering.md` mục 5.1) không có số tồn trong fingerprint. Case "đơn vị cuối" vẫn đạt vì kết quả mong đợi giống nhau, nhưng 409 ở đó có thể đến từ lỗi này thay vì từ kiểm tồn.

## Kiểm tra

- `npm run test:e2e`: toàn bộ đạt; skip gồm các case có task follow-up (69–75).
- `npm run lint`, `typecheck` đạt; không đổi file trong `src/`.
