# Report: 61 e2e HTTP cho Tồn kho

`test/admin/inventory/inventory.e2e-spec.ts` (12 test) theo quy ước của ticket 58. Giữ hàng đặt qua `reserved_quantity`; Hàng chờ xuất dựng bằng một đơn COD thật (`POST /checkout/quote` rồi `POST /checkout/orders/COD`). Status thành công theo contract: `POST` không có `@HttpCode` trả 201, kể cả `confirm`.

| Case                                                                                                                                                                       | Kết quả                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| BR-INV-02: `GET` trả `onShelfQuantity` 5, `reservedQuantity` 2, `availableQuantity` 3, `maximumDecrease` 3; Biến thể không có dòng tồn 404; 401; Khách hàng 403; Staff 200 | đạt                                  |
| BR-INV-09: tăng 6 → tồn 10, một movement (`reason`, `quantityDelta`, before/after, `actorUserId` là người gọi)                                                             | đạt                                  |
| US-701 AC2: thiếu `reason`, `reason` 2 ký tự, `delta` 1.5 → 400; `delta` 0 → 409; không movement                                                                           | đạt                                  |
| BR-INV-11: tồn 5 giữ 2, −4 → 409 nêu tối đa 3, không đổi gì; −3 → còn 2                                                                                                    | đạt                                  |
| Quyền ghi: Staff 403; Vai trò tuỳ biến có `CATALOG_PRODUCT_MANAGE` 201                                                                                                     | đạt                                  |
| `POST /counts`: 201, chụp `onShelfAtCount`, `awaitingAtCount`, `discrepancy`; tồn không đổi; −1, 2.5 → 400; Biến thể lạ 404                                                | đạt                                  |
| BR-INV-12: đổi tồn giữa tạo và xác nhận → chênh lệch theo tồn lúc xác nhận; movement `Stock count confirmation <countId>`                                                  | đạt                                  |
| BR-INV-12: đơn COD 2 đơn vị, số đếm = tồn + 2 → xác nhận không đổi tồn                                                                                                     | đạt                                  |
| BR-INV-11 qua Kiểm kê: giảm vượt Số lượng bán được 409; phiếu chưa xác nhận, không movement                                                                                | đạt                                  |
| Xác nhận lần hai trả cùng phiếu; hai xác nhận song song đều 201, tồn đổi một lần, một movement                                                                             | đạt                                  |
| `countId` lạ 404                                                                                                                                                           | đạt                                  |
| `variantId`/`countId` không phải UUID                                                                                                                                      | skip: cả bốn route trả 500 (task 73) |

## Lệch quyền Staff

Code: `GET` cần `CATALOG_PRODUCT_VIEW`, ba route ghi cần `CATALOG_PRODUCT_MANAGE`; Vai trò hệ thống `Staff` chỉ có quyền xem, nên Staff 403 khi điều chỉnh, tạo và xác nhận Kiểm kê. `docs/canonical/business/02-actors-permissions.md` (dòng "Nhập kho, điều chỉnh Tồn kho" và "Kiểm kê": Staff ✅) và cms#05/07 giao các việc này cho Staff. Test theo code hiện tại; quyết định Quyền riêng cho Tồn kho (ví dụ `OPERATIONS_INVENTORY_*`) thuộc ticket 65 hoặc một ticket riêng, cần người dùng chốt.

## Lỗi tìm thấy

| Task                                          | Route và input                                                                       | Thực tế | Đúng         |
| --------------------------------------------- | ------------------------------------------------------------------------------------ | ------- | ------------ |
| [73](../../todo/73-inventory-id-uuid/spec.md) | `GET /admin/inventory/not-a-uuid`, `/adjust`, `/counts`, `counts/not-a-uuid/confirm` | 500     | 404 hoặc 400 |

## Kiểm tra

- `npm run test:e2e`: 236 đạt, 6 skip (5 có sẵn, 1 của ticket này kèm task 73).
- `npm run e2e:contract-report`: không operation `Inventory` nào ở bảng (a) hay (b).
- `npm run lint`, `typecheck` đạt; không đổi file trong `src/`.
