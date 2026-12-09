---
status: done
pr: #200
blocked-by:
  - 58-e2e-ci-gate
---

# E2e đồng thời và quote lỗi thời cho đặt đơn COD

## Yêu cầu

**Blocked by:** 58-e2e-ci-gate

**What to build:** E2e chứng minh đặt đơn COD không bán vượt tồn khi nhiều người cùng mua đơn vị cuối, không tạo hai đơn từ một quote hay một Idempotency-Key, không vượt lượt Voucher, và từ chối quote khi giá, tồn, khuyến mãi đã đổi. Không đổi code trong `src/`.

**Nguồn:** BR-INV-04, BR-INV-06, BR-VCH-04, BR-VCH-07 trong `docs/canonical/business/04-business-rules.md`; ADR 0010, ADR 0013 (đơn phải khớp quote đã xác nhận); `docs/canonical/architecture/04-data-consistency.md` mục 8 (Idempotency); `docs/canonical/testing/strategy.md` dòng "Đồng thời" (hai người mua món cuối, lượt Voucher cuối); gate Backend "Cart/Quote/COD race and idempotency cases pass" (workspace `docs/business-implementation/phases/phase-0.md`).

Work Item: `P0-TST-BE-CHK` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

### Hiện trạng

`test/storefront/checkout/checkout.e2e-spec.ts` (sau ticket 58 dùng builder chung) đã có, **không viết lại**:

- hai request song song cùng Idempotency-Key trả cùng body; dùng lại key với body khác 409;
- thiếu Idempotency-Key 400;
- quote lỗi thời vì đổi Giá bán 409, không tạo đơn, không trừ tồn;
- gắn đơn với Khách hàng; ghi lượt Voucher; vượt hạn mức COD 409.

Logic: `src/modules/checkout/application/place-cod-order.service.ts` (khoá quote, so lại với quote, trừ tồn qua `InventoryService.commitStockForOrder`), `checkout-calculator.service.ts` (khoá Biến thể và tồn khi đặt đơn). `orders.quote_id` là unique.

### Phạm vi

Theo mục "Quy ước cho 59–64" của [ticket 58](58-e2e-ci-gate.md). Test đồng thời ở file mới `test/system/checkout-race.e2e-spec.ts`; case tuần tự thêm vào `checkout.e2e-spec.ts`. Biến thể qua `catalog-fixtures.ts`, Voucher qua `voucher-fixtures.ts`, tài khoản qua `test-accounts.ts`. Mỗi lần bị từ chối: kiểm số đơn, `inventory.quantity`, `awaiting_dispatch_items`, `vouchers.used_count`, `voucher_usages` không đổi. Không kiểm `inventory_movements` của đơn: thuộc ticket 51.

#### Đồng thời (`checkout-race.e2e-spec.ts`)

- [ ] BR-INV-06 đơn vị cuối: tồn 1, hai Khách vãng lai mỗi người một quote 1 đơn vị (quote không giữ hàng nên cả hai quote thành công), đặt song song với key khác nhau: đúng một 201, một 409; tồn 0, một đơn, một dòng Hàng chờ xuất.
- [ ] BR-INV-06 nhiều người: tồn 2, năm quote 1 đơn vị đặt song song: đúng hai đơn; tồn 0, không âm.
- [ ] Một quote, hai Idempotency-Key khác nhau, đặt song song: đúng một đơn cho quote đó, request còn lại 409; tồn trừ một lần.
- [ ] Một Idempotency-Key, năm request song song: đúng một đơn, tồn trừ một lần; mọi response 201 có body giống nhau; 409 chỉ chấp nhận với message `still processing` của service.
- [ ] Lượt Voucher cuối (BR-VCH-04): `totalLimit` 1, hai Khách vãng lai số điện thoại khác nhau, đặt song song: một 201, một 409; `used_count` 1, một dòng `voucher_usages`.
- [ ] BR-VCH-07: `perBuyerLimit` 1, hai quote cùng số điện thoại đặt song song: một đơn.

#### Quote lỗi thời (`checkout.e2e-spec.ts`)

- [ ] Tồn giảm sau quote (điều chỉnh qua `POST /admin/inventory/:variantId/adjust`) xuống dưới số lượng của quote: 409.
- [ ] Giá khuyến mãi bắt đầu sau quote (`POST /admin/products/:productId/sale-prices`, không gửi `startsAt`): 409. Quote mới có giá khuyến mãi, đặt đơn 201 với đơn giá trên Dòng đơn hàng bằng giá khuyến mãi.
- [ ] Biến thể bị `ARCHIVED` sau quote: 409.
- [ ] Quote hết hạn (đặt `expires_at` về quá khứ bằng Prisma): 409.
- [ ] Khách hàng B dùng quote của Khách hàng A: 403. Quote không tồn tại: 404.

Status lỗi lấy theo `@ApiErrorResponses` và message của service; chỗ nào luật và code lệch thì theo quy ước "test lộ lỗi".

### Tiêu chí nghiệm thu

- [ ] Mọi case ở mục Phạm vi có test đạt, hoặc `it.skip` kèm ticket follow-up.
- [ ] Test đồng thời chạy 10 lần liên tiếp local không flaky (`npm run test:e2e -- test/system/checkout-race.e2e-spec.ts`, ghi kết quả vào `report.md`).
- [ ] Không đổi file trong `src/`; Swagger diff rỗng.
- [ ] `npm run lint`, `typecheck`, `test:e2e` đạt; CI xanh.
- [ ] `report.md` ghi kết quả và lỗi tìm thấy.

## Kết quả

### Report: 63 e2e đồng thời và quote lỗi thời cho đặt đơn COD (`report.md`)

Theo quy ước của ticket 58. Mỗi lần bị từ chối, test kiểm số đơn, `inventory.quantity`, `awaiting_dispatch_items` (và `used_count`, `voucher_usages` ở case Voucher) không đổi.

#### Đồng thời (`test/system/checkout-race.e2e-spec.ts`)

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

#### Quote lỗi thời (thêm vào `test/storefront/checkout/checkout.e2e-spec.ts`)

| Case                                                                                         | Kết quả |
| -------------------------------------------------------------------------------------------- | ------- |
| Tồn giảm dưới số lượng quote (`POST /admin/inventory/:variantId/adjust`) → 409               | đạt     |
| Giá khuyến mãi bắt đầu sau quote → 409; quote mới, đơn 201 với `unit_price` = giá khuyến mãi | đạt     |
| Biến thể `ARCHIVED` sau quote → 409                                                          | đạt     |
| Quote hết hạn → 409                                                                          | đạt     |
| Khách hàng B dùng quote của A → 403; quote lạ → 404                                          | đạt     |

#### Lỗi tìm thấy

| Task                                        | Tình huống                                                           | Thực tế                                                           | Đúng              |
| ------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------- |
| [75](75-quote-fingerprint-without-stock.md) | Tồn 2, năm Khách vãng lai mỗi người quote 1 đơn vị rồi đặt song song | 1 đơn; 4 request 409 "Price, stock, voucher, or shipping changed" | 2 đơn (BR-INV-06) |

Nguyên nhân: `CheckoutCalculatorService` đưa `availableQuantity` và `reservedQuantity` của từng dòng vào `fingerprint`, nên mọi biến động tồn làm mọi quote đang mở của Biến thể đó lỗi thời, dù vẫn đủ hàng. Thiết kế (`ordering.md` mục 5.1) không có số tồn trong fingerprint. Case "đơn vị cuối" vẫn đạt vì kết quả mong đợi giống nhau, nhưng 409 ở đó có thể đến từ lỗi này thay vì từ kiểm tồn.

#### Kiểm tra

- `npm run test:e2e`: toàn bộ đạt; skip gồm các case có task follow-up (69–75).
- `npm run lint`, `typecheck` đạt; không đổi file trong `src/`.
