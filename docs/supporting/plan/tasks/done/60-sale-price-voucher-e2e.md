---
status: done
pr: #197
blocked-by:
  - 58-e2e-ci-gate
---

# E2e cho Giá khuyến mãi và Voucher ở Back-office

## Yêu cầu

**Blocked by:** 58-e2e-ci-gate

**What to build:** E2e cho 5 operation tag `Admin CMS — Sale prices` và 5 operation tag `Admin CMS — Vouchers`: tạo, đọc, sửa, kết thúc, xoá, phân quyền và các luật chồng thời gian, trạng thái, khoá trường sau khi dùng. Không đổi code trong `src/`.

**Nguồn:** BR-PRC-01 đến BR-PRC-06, BR-VCH-03, BR-VCH-09, BR-VCH-11 (`docs/canonical/business/04-business-rules.md`); US-804, US-901 (`docs/canonical/business/03-user-stories.md`); Feature F03 và F07 trong workspace `docs/business-implementation/features.md` (Backend chưa có e2e).

Work Item: `P0-TST-BE-PRC` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

### Hiện trạng

- Giá khuyến mãi: `src/modules/catalog/pricing/admin/controllers/admin-sale-price.controller.ts`, chỉ có unit test `src/modules/catalog/pricing/infrastructure/admin-sale-price.service.spec.ts`. Chồng thời gian chặn bằng constraint `sale_prices_no_overlap` (EXCLUDE USING gist). `startsAt` không được ở quá khứ, `endsAt` không tính (exclusive).
- Voucher: `src/modules/voucher/admin/controllers/admin-voucher.controller.ts`; mã chuẩn hoá in hoa ở DTO; khoá trường sau lượt dùng đầu ở `admin-voucher.service.ts`.
- Quyền: đọc cần `PRICING_SALE_PRICE_VIEW` / `PRICING_VOUCHER_VIEW`, ghi cần `_MANAGE`. Vai trò hệ thống `Staff` không có quyền `PRICING_*` nào, nên 403 cả khi đọc.
- Chưa có `Clock` port trong code (ADR 0016 chưa áp dụng): trạng thái "đã kết thúc" dựng bằng cách dời `starts_at`/`ends_at` về quá khứ bằng Prisma sau khi tạo.

### Phạm vi

Theo mục "Quy ước cho 59–64" của [ticket 58](58-e2e-ci-gate.md). File: `test/admin/catalog/sale-prices.e2e-spec.ts`, `test/admin/voucher/vouchers.e2e-spec.ts`. Quyền tuỳ biến qua `test-accounts.ts`; Biến thể qua `catalog-fixtures.ts`; Voucher đã dùng qua `voucher-fixtures.ts` cộng một dòng `voucher_usages`.

Status lỗi lấy theo `@ApiErrorResponses` của route và message của service; chỗ nào luật và code lệch thì theo quy ước "test lộ lỗi".

#### Giá khuyến mãi

- [ ] Quyền: không token 401; `Staff` 403 cho mọi route; Vai trò chỉ có `PRICING_SALE_PRICE_VIEW` đọc được danh sách nhưng 403 khi tạo, sửa, kết thúc, xoá.
- [ ] `POST`: `price` cho nhiều Biến thể trả một dòng mỗi Biến thể; `percentOff` tính riêng từng Biến thể và làm tròn xuống đến đồng (ví dụ giá 199 999, 15%).
- [ ] Validation 400: gửi cả `price` và `percentOff` hoặc không gửi cái nào; `percentOff` 0 hoặc 100; `endsAt` ≤ `startsAt`; `startsAt` ở quá khứ; `variantIds` rỗng, trùng, không phải UUID.
- [ ] BR-PRC-01: giá ≥ Giá bán bị từ chối. Biến thể của Sản phẩm khác và Sản phẩm không tồn tại trả 404.
- [ ] BR-PRC-02: chồng thời gian với Giá khuyến mãi có sẵn của cùng Biến thể trả 409; liền kề (`endsAt` cũ = `startsAt` mới) được. Lô nhiều Biến thể có một Biến thể chồng: 409 và không dòng nào được tạo.
- [ ] BR-PRC-02 đồng thời: hai `POST` song song chồng nhau trên **một** Biến thể: một 201, một 409, DB còn một dòng. Trường hợp nhiều Biến thể khoá ngược thứ tự thuộc ticket [55](../todo/55-checkout-transaction-hardening.md).
- [ ] `GET` danh sách: thứ tự `startsAt` mới nhất trước, `status` đúng theo lúc gọi (sắp diễn ra, đang hiệu lực, đã kết thúc).
- [ ] BR-PRC-06 `PATCH`: sắp diễn ra đổi được `price`, `startsAt`, `endsAt`; đang hiệu lực chỉ đổi `endsAt` (đổi `price`/`startsAt` 409); đã kết thúc 409; `endsAt` ở quá khứ 400; sửa thành chồng thời gian 409; id không tồn tại 404.
- [ ] `POST /sale-prices/:id/end`: đang hiệu lực trả 200 với trạng thái đã kết thúc; sắp diễn ra 409; không tồn tại 404.
- [ ] `DELETE`: sắp diễn ra 204; đang hiệu lực hoặc đã kết thúc 409; không tồn tại 404.
- [ ] BR-PRC-03: khi đang hiệu lực, `GET /products/:id` (storefront) trả giá khuyến mãi; sau `end` trả lại Giá bán.
- [ ] BR-PRC-05: hạ Giá bán của Biến thể (`PATCH /admin/products/:id/variants/:variantId`) xuống bằng hoặc dưới Giá khuyến mãi đang hoặc sắp hiệu lực bị từ chối.

#### Voucher

- [ ] Quyền: như Giá khuyến mãi, với `PRICING_VOUCHER_VIEW` / `PRICING_VOUCHER_MANAGE`.
- [ ] `POST`: `sale10` lưu thành `SALE10` (BR-VCH-09); trùng mã khác hoa thường 409; mã sai định dạng 400.
- [ ] BR-VCH-03: `PERCENT` với `value` > 100 400; `maxDiscount` cho `FIXED` 400; `endsAt` ≤ `startsAt` 400; thiếu trường bắt buộc 400.
- [ ] `GET` danh sách: envelope `{ data, meta }`; lọc `q` một phần mã, không phân biệt hoa thường; lọc `status`; `limit` 101 trả 400.
- [ ] `GET /:id`: 200, không tồn tại 404.
- [ ] BR-VCH-11 `PATCH` Voucher chưa dùng: đổi được mọi trường; gửi `code` 400 (trường không cho phép).
- [ ] BR-VCH-11 Voucher đã dùng: đổi trường bị khoá 409; đổi `endsAt`, `totalLimit` (≥ số đã dùng), `perBuyerLimit`, `isActive` được; `totalLimit` dưới số đã dùng 400; gửi `null` cho trường không nhận null 400.
- [ ] `DELETE`: chưa dùng 204; đã dùng 409; không tồn tại 404.

Lượt dùng Voucher đồng thời khi đặt đơn thuộc ticket 63.

### Tiêu chí nghiệm thu

- [ ] Mọi case ở mục Phạm vi có test đạt, hoặc `it.skip` kèm ticket follow-up.
- [ ] `npm run e2e:contract-report` không còn operation hai tag trên ở bảng (a) hay (b).
- [ ] Không đổi file trong `src/`; Swagger diff rỗng.
- [ ] `npm run lint`, `typecheck`, `test:e2e` đạt; CI xanh.
- [ ] `report.md` ghi kết quả và lỗi tìm thấy.

## Kết quả

### Report: 60 e2e cho Giá khuyến mãi và Voucher ở Back-office (`report.md`)

`test/admin/catalog/sale-prices.e2e-spec.ts` (12 test) và `test/admin/voucher/vouchers.e2e-spec.ts` (8 test), theo quy ước của ticket 58. Quyền tuỳ biến qua `TestAccounts.withPermissions`, Biến thể qua `CatalogFixtures`, Voucher qua `VoucherFixtures`.

#### Giá khuyến mãi

| Case                                                                                                                                                                     | Kết quả |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| 401 không token, 403 Staff cho 5 route; chỉ `PRICING_SALE_PRICE_VIEW` đọc được, 403 khi tạo, sửa, kết thúc, xoá; DB không đổi                                            | đạt     |
| `price` cho 2 Biến thể → 2 dòng; `percentOff` 15% trên 300 000 và 199 999 → 255 000 và 169 999 (làm tròn xuống)                                                          | đạt     |
| 400: cả `price` và `percentOff`, không cái nào, `percentOff` 0 và 100, `endsAt` = `startsAt`, `startsAt` quá khứ, `variantIds` rỗng, trùng, không phải UUID              | đạt     |
| BR-PRC-01: giá = Giá bán 400; Biến thể của Sản phẩm khác 404; Sản phẩm không tồn tại 404                                                                                 | đạt     |
| BR-PRC-02: chồng 409, liền kề 201, lô có một Biến thể chồng 409 và không tạo dòng nào                                                                                    | đạt     |
| BR-PRC-02 đồng thời: hai `POST` chồng trên một Biến thể → 201 và 409, còn một dòng                                                                                       | đạt     |
| Danh sách theo `startsAt` mới nhất trước, `UPCOMING`/`ACTIVE`/`ENDED` đúng lúc gọi                                                                                       | đạt     |
| BR-PRC-06: sắp diễn ra đổi giá và thời gian; đang hiệu lực chỉ đổi `endsAt` (giá, `startsAt` 409); `endsAt` quá khứ 400; sửa thành chồng 409; đã kết thúc 409; id lạ 404 | đạt     |
| `end`: đang hiệu lực 200 `ENDED`; sắp diễn ra 409; lạ 404                                                                                                                | đạt     |
| `DELETE`: sắp diễn ra 204; đang hiệu lực, đã kết thúc 409; lạ 404                                                                                                        | đạt     |
| BR-PRC-03: storefront trả `effectivePrice` = giá khuyến mãi khi đang chạy, = Giá bán sau `end`                                                                           | đạt     |
| BR-PRC-05: hạ Giá bán xuống bằng giá khuyến mãi đang chạy hoặc dưới giá sắp diễn ra → 409; giá trên vẫn sửa được                                                         | đạt     |

#### Voucher

| Case                                                                                                                                                                                   | Kết quả |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 401, 403 Staff cho 5 route; chỉ `PRICING_VOUCHER_VIEW` đọc danh sách và chi tiết, 403 khi tạo, sửa, xoá                                                                                | đạt     |
| BR-VCH-09: `sale10…` lưu chữ hoa; trùng mã khác hoa thường 409; mã sai định dạng 400                                                                                                   | đạt     |
| BR-VCH-03: `PERCENT` > 100, `maxDiscount` cho `FIXED`, `endsAt` = `startsAt`, thiếu `startsAt` → 400                                                                                   | đạt     |
| Danh sách `{ data, meta }`; `q` một phần mã không phân biệt hoa thường; lọc `status`; `limit` 101 → 400                                                                                | đạt     |
| `GET /:id` 200; id lạ 404                                                                                                                                                              | đạt     |
| BR-VCH-11 chưa dùng: đổi mọi trường; gửi `code` 400                                                                                                                                    | đạt     |
| BR-VCH-11 đã dùng: trường khoá 409; `endsAt`, `totalLimit` (= số đã dùng), `perBuyerLimit`, `isActive` đổi được; `totalLimit` dưới số đã dùng 400; `null` cho `endsAt`, `isActive` 400 | đạt     |
| `DELETE`: chưa dùng 204; đã dùng 409; lạ 404                                                                                                                                           | đạt     |

"Đã dùng" đặt bằng `used_count` qua `VoucherFixtures`: service khoá trường và chặn xoá theo cột này. Không chèn dòng `voucher_usages` vì cột đó bắt buộc khoá ngoại tới một đơn thật; lượt dùng thật khi đặt đơn thuộc ticket 63.

#### Lỗi tìm thấy

Không có.

#### Kiểm tra

- `npm run test:e2e` (PostgreSQL 17, Redis 8): 245 đạt, 5 skip (đã có từ trước, kèm task follow-up).
- `npm run e2e:contract-report`: không operation nào của hai tag ở bảng (a) hay (b); 77/102 operation có happy path (trước ticket: 67).
- `npm run lint`, `typecheck` đạt; không đổi file trong `src/`.
