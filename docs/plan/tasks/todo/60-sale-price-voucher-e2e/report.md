# Report: 60 e2e cho Giá khuyến mãi và Voucher ở Back-office

`test/admin/catalog/sale-prices.e2e-spec.ts` (12 test) và `test/admin/voucher/vouchers.e2e-spec.ts` (8 test), theo quy ước của ticket 58. Quyền tuỳ biến qua `TestAccounts.withPermissions`, Biến thể qua `CatalogFixtures`, Voucher qua `VoucherFixtures`.

## Giá khuyến mãi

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

## Voucher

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

## Lỗi tìm thấy

Không có.

## Kiểm tra

- `npm run test:e2e` (PostgreSQL 17, Redis 8): 245 đạt, 5 skip (đã có từ trước, kèm task follow-up).
- `npm run e2e:contract-report`: không operation nào của hai tag ở bảng (a) hay (b); 77/102 operation có happy path (trước ticket: 67).
- `npm run lint`, `typecheck` đạt; không đổi file trong `src/`.
