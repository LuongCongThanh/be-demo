# Report: 59 e2e cho Giỏ hàng

## Case

`test/storefront/cart/cart.e2e-spec.ts` (giỏ vãng lai, giỏ Khách hàng) và `cart-merge.e2e-spec.ts` (gộp giỏ). Biến thể và tồn kho qua `catalog-fixtures.ts`, tài khoản qua `test-accounts.ts`.

| Case                                                                                                           | Kết quả                                       |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| BR-CRT-02: `GET /cart` không header tạo giỏ trống 30 ngày; có header trả cùng giỏ **và gia hạn**               | skip: không gia hạn (task 69)                 |
| `POST /cart/items` theo Giá áp dụng; thêm lại cộng dồn                                                         | đạt                                           |
| BR-INV-03: thêm vào giỏ không đổi `quantity`, `reserved_quantity`                                              | đạt                                           |
| BR-CRT-05: tổng > 10 → 409; 0, 11, 1.5, thiếu `variantId`, không phải UUID → 400; giỏ không đổi                | đạt                                           |
| Hết hàng 409; vượt Số lượng bán được 409 kèm mức tối đa; Biến thể `ARCHIVED`, không tồn tại 404; giỏ không đổi | đạt                                           |
| BR-CAT-07: Biến thể của Sản phẩm `DRAFT` → 404                                                                 | skip: trả 201 (task 70)                       |
| `PATCH` đổi số lượng; vượt 409; dòng của giỏ khác 404                                                          | đạt                                           |
| `DELETE` xoá; lần hai 404                                                                                      | đạt                                           |
| BR-CRT-04: đổi giá → giá mới, `priceChanged: true`                                                             | đạt                                           |
| BR-CRT-02: giỏ hết hạn → giỏ trống mới                                                                         | skip: trả 409 vì trùng `session_id` (task 71) |
| `itemId` không phải UUID                                                                                       | skip: trả 500 (task 72)                       |
| ADR 0009: hai `POST /cart/items` song song 6 + 6 → 201 và 409, cuối 6                                          | đạt                                           |
| `/cart/me*`: 401 không token; 403 Staff, Admin (4 route)                                                       | đạt                                           |
| `GET /cart/me` tạo giỏ một lần; hai lần đăng nhập thấy cùng giỏ                                                | đạt                                           |
| Giỏ Khách hàng thêm, sửa, xoá; `itemId` của giỏ vãng lai hay Khách hàng khác 404                               | đạt                                           |
| Merge: 401, 403 Staff, 400 thiếu header, 404 session lạ                                                        | đạt                                           |
| Merge: 404 giỏ hết hạn, đã gộp                                                                                 | đạt                                           |
| BR-CRT-03: {A:2, B:1} + {A:3} → {A:5, B:1}, không warning, giỏ vãng lai `MERGED`                               | đạt                                           |
| Cộng dồn > 10 hoặc > Số lượng bán được → chặn, warning `Quantity capped` với số cuối                           | đạt                                           |
| Biến thể `ARCHIVED` → warning `Variant unavailable`, không thêm                                                | đạt                                           |
| Khách hàng chưa có giỏ: merge tạo giỏ                                                                          | đạt                                           |
| ADR 0009: hai merge song song → 201 và 404, cộng một lần                                                       | đạt                                           |

## Lỗi tìm thấy

| Task                                                      | Route và input                                                | Thực tế                | Đúng theo luật              |
| --------------------------------------------------------- | ------------------------------------------------------------- | ---------------------- | --------------------------- |
| [69](../../todo/69-guest-cart-read-extends-ttl/spec.md)   | `GET /cart` có `X-Cart-Session` của giỏ còn hạn               | `expires_at` không đổi | gia hạn 30 ngày (BR-CRT-02) |
| [70](../../todo/70-cart-rejects-inactive-product/spec.md) | `POST /cart/items` với Biến thể `ACTIVE` của Sản phẩm `DRAFT` | 201                    | 404 (BR-CAT-07)             |
| [71](../../todo/71-expired-guest-cart-session/spec.md)    | `GET /cart` với `sessionId` của giỏ hết hạn                   | 409                    | giỏ trống mới (BR-CRT-02)   |
| [72](../../todo/72-cart-item-id-uuid/spec.md)             | `PATCH /cart/items/not-a-uuid`                                | 500                    | 404 hoặc 400                |

## Header hay cookie

Câu hỏi mở của spec đã được người dùng chốt ngày 2026-12-01 (giữ header) và be-demo#66 khai `X-Cart-Session` trong contract (`openapi-v0.9.0`). Storefront ticket 51 vẫn mô tả "cookie của Backend": cần sửa câu đó khi làm storefront#51.

## Kiểm tra

- `npm run test:e2e` (PostgreSQL 17, Redis 8): 225 đạt, 5 skip (1 có sẵn, 4 của ticket này kèm task follow-up).
- `npm run e2e:contract-report`: không operation `Cart` nào ở bảng (a) hay (b); 67/102 operation có happy path (baseline ticket 58: 58).
- `npm run lint`, `typecheck`; không đổi file trong `src/`.
