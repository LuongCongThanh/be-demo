# Report: 58 e2e chặn merge trong CI và báo cáo operation chưa có e2e

## Đã làm

- `ci.yml`, job `e2e-test`: thêm service Redis (`redis:8-alpine`, health check `redis-cli ping`) và `REDIS_URL`; sau `test:e2e` chạy `npm run e2e:contract-report -- --summary "$GITHUB_STEP_SUMMARY"` với `if: always()`, chỉ báo cáo. `build` vẫn `needs` `e2e-test`.
- `test/support/contract-operation-recorder.ts` ghi `{ method, route, status }` của từng request khớp route vào `.e2e-contract/operations.jsonl`; gắn trong `createTestApp` và hai spec auth tự dựng app. `test/support/e2e-global-setup.ts` xoá file đầu mỗi lần chạy. `/.e2e-contract` trong `.gitignore`.
- `scripts/e2e-contract-coverage.ts` (`npm run e2e:contract-report`, cờ `--summary`, `--strict`); phần thuần có unit test `scripts/e2e-contract-coverage.spec.ts`.
- Builder dùng chung: `test/support/test-accounts.ts`, `catalog-fixtures.ts`, `voucher-fixtures.ts`. `checkout.e2e-spec.ts` dùng ba builder; 4 test giữ nguyên assertion.
- Tài liệu: `docs/canonical/testing/strategy.md` mục "Lệnh và CI", dòng `ci.yml` trong `CONTRIBUTING.md`.
- Không đổi file nào trong `src/`.

## Case

| Case                                                                                                       | Kết quả |
| ---------------------------------------------------------------------------------------------------------- | ------- |
| Unit: path có tham số `{param}` → `:param`                                                                 | đạt     |
| Unit: liệt kê operation, bỏ key không phải method                                                          | đạt     |
| Unit: hai method cùng path tính riêng                                                                      | đạt     |
| Unit: operation chỉ có status ≥ 400                                                                        | đạt     |
| Unit: route ghi nhận không có trong contract bị bỏ qua                                                     | đạt     |
| Unit: Markdown hai bảng và tổng                                                                            | đạt     |
| E2e: recorder ghi `/api/v1/cart/items/:itemId` (mẫu route Express 5, URI versioning), không ghi URL cụ thể | đạt     |
| E2e: request không khớp route nào không được ghi                                                           | đạt     |
| E2e: 4 test checkout chạy trên builder                                                                     | đạt     |

Toàn bộ `npm run test:e2e` trên PostgreSQL 17 và Redis 8 (container): 30 file, 207 test đạt, 1 skipped (có sẵn).

## Branch protection

`gh api repos/LuongCongThanh/be-demo/branches/<branch>/protection` ngày 2026-12-02:

```text
dev:  {"checks":["agent-config","build","commit-message-policy","docs-links","e2e-test","lint","openapi-contract","typecheck","unit-test","pr-body / template-sections","pr-title / conventional-title"],"strict":false}
main: {"checks":["agent-config","build","commit-message-policy","conventional-title","docs-links","e2e-test","lint","openapi-contract","template-sections","typecheck","unit-test"],"strict":false}
```

`e2e-test` đã là required check ở cả `dev` và `main`; không cần đổi settings.

## Baseline cho 59–64

Lần chạy đầu (local, 2026-12-02): **58/102 operation có happy path**, 43 chưa được gọi lần nào, 1 chỉ có status ≥ 400. Bảng đầy đủ:

### Operation của contract chưa có e2e

#### Chưa được gọi (43)

| operationId                                    | Method | Path                                                         | Tag                             |
| ---------------------------------------------- | ------ | ------------------------------------------------------------ | ------------------------------- |
| `AdminProductOptionController_updateColor_v1`  | PATCH  | `/api/v1/admin/colors/{id}`                                  | Admin CMS — Sizes & Colors      |
| `AdminRoleController_findAccountRoles_v1`      | GET    | `/api/v1/admin/internal-accounts/{accountId}/roles`          | Admin CMS — Roles & Permissions |
| `AdminRoleController_removeRoleFromAccount_v1` | DELETE | `/api/v1/admin/internal-accounts/{accountId}/roles/{roleId}` | Admin CMS — Roles & Permissions |
| `AdminRoleController_assignRole_v1`            | PUT    | `/api/v1/admin/internal-accounts/{accountId}/roles/{roleId}` | Admin CMS — Roles & Permissions |
| `InventoryController_confirmCount_v1`          | POST   | `/api/v1/admin/inventory/counts/{countId}/confirm`           | Inventory                       |
| `InventoryController_get_v1`                   | GET    | `/api/v1/admin/inventory/{variantId}`                        | Inventory                       |
| `InventoryController_adjust_v1`                | POST   | `/api/v1/admin/inventory/{variantId}/adjust`                 | Inventory                       |
| `InventoryController_createCount_v1`           | POST   | `/api/v1/admin/inventory/{variantId}/counts`                 | Inventory                       |
| `AdminRoleController_listPermissions_v1`       | GET    | `/api/v1/admin/permissions`                                  | Admin CMS — Roles & Permissions |
| `AdminProductController_presignImage_v1`       | POST   | `/api/v1/admin/products/{id}/images/presign`                 | Admin CMS — Products            |
| `AdminProductController_removeImage_v1`        | DELETE | `/api/v1/admin/products/{id}/images/{imageId}`               | Admin CMS — Products            |
| `AdminSalePriceController_list_v1`             | GET    | `/api/v1/admin/products/{productId}/sale-prices`             | Admin CMS — Sale prices         |
| `AdminSalePriceController_create_v1`           | POST   | `/api/v1/admin/products/{productId}/sale-prices`             | Admin CMS — Sale prices         |
| `AdminRoleController_findAllRoles_v1`          | GET    | `/api/v1/admin/roles`                                        | Admin CMS — Roles & Permissions |
| `AdminRoleController_createRole_v1`            | POST   | `/api/v1/admin/roles`                                        | Admin CMS — Roles & Permissions |
| `AdminRoleController_removeRole_v1`            | DELETE | `/api/v1/admin/roles/{id}`                                   | Admin CMS — Roles & Permissions |
| `AdminRoleController_findOneRole_v1`           | GET    | `/api/v1/admin/roles/{id}`                                   | Admin CMS — Roles & Permissions |
| `AdminRoleController_updateRole_v1`            | PATCH  | `/api/v1/admin/roles/{id}`                                   | Admin CMS — Roles & Permissions |
| `AdminSalePriceController_remove_v1`           | DELETE | `/api/v1/admin/sale-prices/{id}`                             | Admin CMS — Sale prices         |
| `AdminSalePriceController_update_v1`           | PATCH  | `/api/v1/admin/sale-prices/{id}`                             | Admin CMS — Sale prices         |
| `AdminSalePriceController_end_v1`              | POST   | `/api/v1/admin/sale-prices/{id}/end`                         | Admin CMS — Sale prices         |
| `AdminStaffController_findOne_v1`              | GET    | `/api/v1/admin/staff/{id}`                                   | Admin CMS — Staff Management    |
| `AdminVoucherController_findAll_v1`            | GET    | `/api/v1/admin/vouchers`                                     | Admin CMS — Vouchers            |
| `AdminVoucherController_create_v1`             | POST   | `/api/v1/admin/vouchers`                                     | Admin CMS — Vouchers            |
| `AdminVoucherController_remove_v1`             | DELETE | `/api/v1/admin/vouchers/{id}`                                | Admin CMS — Vouchers            |
| `AdminVoucherController_findOne_v1`            | GET    | `/api/v1/admin/vouchers/{id}`                                | Admin CMS — Vouchers            |
| `AdminVoucherController_update_v1`             | PATCH  | `/api/v1/admin/vouchers/{id}`                                | Admin CMS — Vouchers            |
| `AuthController_googleLogin_v1`                | POST   | `/api/v1/auth/google`                                        | Storefront — Authentication     |
| `CartController_getGuest_v1`                   | GET    | `/api/v1/cart`                                               | Cart                            |
| `CartController_addGuest_v1`                   | POST   | `/api/v1/cart/items`                                         | Cart                            |
| `CartController_deleteGuest_v1`                | DELETE | `/api/v1/cart/items/{itemId}`                                | Cart                            |
| `CartController_updateGuest_v1`                | PATCH  | `/api/v1/cart/items/{itemId}`                                | Cart                            |
| `CartController_getCustomer_v1`                | GET    | `/api/v1/cart/me`                                            | Cart                            |
| `CartController_addCustomer_v1`                | POST   | `/api/v1/cart/me/items`                                      | Cart                            |
| `CartController_deleteCustomer_v1`             | DELETE | `/api/v1/cart/me/items/{itemId}`                             | Cart                            |
| `CartController_updateCustomer_v1`             | PATCH  | `/api/v1/cart/me/items/{itemId}`                             | Cart                            |
| `CartController_merge_v1`                      | POST   | `/api/v1/cart/merge`                                         | Cart                            |
| `MeController_updateProfile_v1`                | PATCH  | `/api/v1/me`                                                 | Storefront — Authentication     |
| `MeController_listAddresses_v1`                | GET    | `/api/v1/me/addresses`                                       | Storefront — Authentication     |
| `MeController_createAddress_v1`                | POST   | `/api/v1/me/addresses`                                       | Storefront — Authentication     |
| `MeController_deleteAddress_v1`                | DELETE | `/api/v1/me/addresses/{addressId}`                           | Storefront — Authentication     |
| `MeController_updateAddress_v1`                | PATCH  | `/api/v1/me/addresses/{addressId}`                           | Storefront — Authentication     |
| `ProductController_findOneBySlug_v1`           | GET    | `/api/v1/products/slug/{slug}`                               | Storefront — Products           |

#### Chỉ có status ≥ 400 (1)

| operationId                           | Method | Path                                         | Tag                   |
| ------------------------------------- | ------ | -------------------------------------------- | --------------------- |
| `ProductController_findOneVariant_v1` | GET    | `/api/v1/products/{id}/variants/{variantId}` | Storefront — Products |

58/102 operation có happy path.
