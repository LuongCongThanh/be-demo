---
status: done
pr: #190
blocked-by: []
---

# E2e chặn merge trong CI và báo cáo operation chưa có e2e

## Yêu cầu

**Blocked by:** —

**What to build:** Mọi PR chạy toàn bộ e2e trên PostgreSQL và Redis thật, đỏ thì không merge được. Mỗi lần chạy in danh sách operation của contract (`docs/openapi/openapi.json`) chưa có e2e nào gọi tới. Kèm builder fixture dùng chung trong `test/support/` để 59–64 không chép lại. Không đổi code trong `src/`.

**Nguồn:** quyết định 2026-12-01 của kế hoạch phát hành: Phase 0 là Foundation, mỗi repo xong nền móng rồi mới làm Feature. Gate Backend yêu cầu "e2e chạy trong CI mỗi PR và chặn merge" và "mọi operation của Contract Version mới nhất có ít nhất một e2e" (workspace `docs/business-implementation/phases/phase-0.md`, mục "Foundation checklists"; `reports/review-2026-12-01.md` mục 5–7). Ticket này là cổng của 59–64.

Work Item: `P0-CI-BE` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

### Hiện trạng

- `.github/workflows/ci.yml` đã có job `e2e-test` chạy trên mọi `pull_request`: service `postgres:17-alpine`, `prisma migrate deploy`, kiểm drift schema/migration, `db:seed`, `npm run test:e2e`. Job `build` `needs` nó. Chưa có service Redis, dù bảng tầng test trong `docs/canonical/testing/strategy.md` ghi "Postgres, Redis thật". Code chưa kết nối Redis (`REDIS_URL` trong `.env.example` còn `[PLANNED]`).
- Branch protection không kiểm được từ file trong repo (`CONTRIBUTING.md` mục CI). Chưa có bằng chứng `e2e-test` là required check của `dev` và `main`.
- Chưa có gì cho biết operation nào thiếu e2e; review 2026-12-01 đếm tay.
- E2e chạy bằng Vitest (`vitest.config.e2e.ts`, `fileParallelism: false`), app dựng qua `test/support/create-test-app.ts`. Fixture bị chép trong từng spec: `tokenFor`, `createVariant`, tạo Voucher bằng Prisma trong `test/storefront/checkout/checkout.e2e-spec.ts`; `tokenFor`, `createProduct`, `createOption` trong `test/admin/catalog/products.e2e-spec.ts`.

### Việc cần làm

#### 1. CI

1. Job `e2e-test`: thêm service `redis` (`redis:8-alpine` như `docker-compose.yml`, port 6379, health check `redis-cli ping`) và env `REDIS_URL: redis://localhost:6379`. Giữ nguyên các bước hiện có.
2. Sau `npm run test:e2e`, thêm bước `npm run e2e:contract-report -- --summary "$GITHUB_STEP_SUMMARY"` với `if: always()`. Bước này không làm job đỏ (xem mục 2).
3. Đọc branch protection của `dev` và `main` (`gh api repos/<owner>/<repo>/branches/<branch>/protection`). Nếu `e2e-test` chưa là required check: không tự đổi settings, ghi vào `report.md` để người có quyền admin bật. Dán output vào `report.md`.
4. Cập nhật `docs/canonical/testing/strategy.md` mục "Lệnh và CI" (Redis trong job e2e, lệnh `e2e:contract-report`, cách chạy local) và dòng `ci.yml` trong `CONTRIBUTING.md`.

#### 2. Báo cáo operation chưa có e2e

Cơ chế: ghi lại operation thật sự được gọi lúc chạy e2e. Không quét chuỗi đường dẫn trong mã test, vì nhiều spec gọi qua helper (`addImage`, `agent[method](path)`) nên quét tĩnh sẽ sót.

1. `test/support/contract-operation-recorder.ts`: `recordContractOperations(app: INestApplication)` gắn một middleware Express bằng `app.use` trước `app.init()`. Khi response phát `finish` và `req.route?.path` có giá trị, `appendFileSync` một dòng JSON `{ method, route, status }` vào `.e2e-contract/operations.jsonl` (đường dẫn tính từ thư mục gốc repo). Request không khớp route nào thì bỏ qua. Kiểm bằng một request rằng `route` có dạng `/api/v1/cart/items/:itemId` (Express 5, URI versioning). Nếu dạng khác thì chuẩn hoá trong script ở bước 3; không sửa `configureApp`.
2. Gọi recorder trong `createTestApp` và trong hai spec tự dựng app: `test/storefront/auth/auth-rate-limiting.e2e-spec.ts`, `test/storefront/auth/auth-register-flow.e2e-spec.ts`. Thêm `globalSetup` (`test/support/e2e-global-setup.ts`) vào `vitest.config.e2e.ts` để xoá file ghi nhận cũ đầu mỗi lần chạy. Thêm `/.e2e-contract` vào `.gitignore`.
3. `scripts/e2e-contract-coverage.ts`, chạy bằng `tsx` qua script npm `e2e:contract-report`. Đọc contract, đổi `{param}` thành `:param`, so với dòng đã ghi theo cặp method + route, in Markdown hai bảng:
   - (a) operation chưa được gọi lần nào;
   - (b) operation chỉ được gọi với status ≥ 400 (chưa có happy path).

   Mỗi dòng: `operationId`, method, path, tag. Cuối báo cáo: tổng số operation và số đã có happy path. Cờ `--summary <file>` ghi thêm báo cáo vào file đó; cờ `--strict` thoát mã 1 khi (a) hoặc (b) khác rỗng; mặc định thoát 0. Thiếu file ghi nhận thì báo lỗi rõ ("chạy `npm run test:e2e` trước") và thoát 1.

4. Tách phần thuần (đọc contract, so khớp, dựng Markdown) khỏi phần đọc ghi file. Unit test `scripts/e2e-contract-coverage.spec.ts` (chạy trong `npm test`) cho: path có tham số, hai method cùng path, operation chỉ có 4xx, route ghi nhận không có trong contract (bỏ qua, không lỗi).
5. CI dùng chế độ báo cáo. Bật `--strict` là việc đóng gate Backend sau 59–64, không thuộc ticket này.

#### 3. Builder fixture dùng chung

Ticket này sở hữu các file dưới đây; 59–65 dùng lại, không chép. Tách từ `checkout.e2e-spec.ts`. Mỗi file một trách nhiệm, không barrel, import tương đối trong `test/support/` (ngoại lệ đã ghi ở `.claude/rules/coding-style.md`).

- `test/support/test-accounts.ts`:
  - tạo tài khoản theo `AccountType` với mật khẩu thật (dựa trên `createTestUser`) và đăng nhập lấy access token;
  - tạo tài khoản nội bộ gắn một Vai trò tuỳ biến có đúng danh sách `Permission` truyền vào (tạo `roles`, `role_permissions`, `user_roles` bằng Prisma **trước** khi đăng nhập, vì đổi Vai trò làm hết phiên);
  - dọn theo `emailDomain` và xoá Vai trò đã tạo.
- `test/support/catalog-fixtures.ts`: tạo danh mục, size, màu với mã duy nhất; tạo Sản phẩm `ACTIVE` kèm Biến thể qua API admin (`POST /admin/products`, `PATCH` status, `POST /admin/products/:id/variants`) rồi đặt tồn kho; nhớ id đã tạo; `cleanup()` xoá theo thứ tự khoá ngoại (movement, phiếu kiểm kê, inventory, Biến thể, Sản phẩm, size, màu, danh mục). Dữ liệu khác (đơn, quote, giỏ) do spec tự dọn trước khi gọi `cleanup()`.
- `test/support/voucher-fixtures.ts`: tạo Voucher bằng Prisma với giá trị mặc định hợp lệ, ghi đè được từng trường; dọn kèm `voucher_usages`.
- `checkout.e2e-spec.ts` chuyển sang dùng ba builder trên; 4 test hiện có giữ nguyên assertion. Không sửa spec khác.

### Quy ước cho 59–64

Các ticket 59–64 tham chiếu mục này thay vì nhắc lại.

- File: `test/<admin|storefront|shared>/<module>/<resource>.e2e-spec.ts`; test đồng thời ở `test/system/<tên>-race.e2e-spec.ts` (`docs/canonical/testing/strategy.md`).
- App qua `createTestApp()`. Cần thay Cổng ngoài thì thêm option cho `createTestApp` (như `categoryTranslationClient`); không `vi.mock`, không mock Prisma, Persistence Port hay `TransactionRunner`.
- Fixture qua builder ở mục 3. Builder mới chỉ một ticket cần thì để trong spec; hai ticket cần thì ticket ghi rõ chủ sở hữu và đặt vào `test/support/`.
- Mỗi spec dùng prefix và email domain riêng, dọn hết trong `afterAll`, không dựa vào dữ liệu seed ngoài hai Vai trò hệ thống `Admin`, `Staff`.
- Mỗi operation trong phạm vi có: happy path (status và shape response theo contract, tác động lên DB), 401 khi thiếu token, 403 khi sai quyền, 400 validation, 404/409 theo `@ApiErrorResponses` của route, và các trường hợp đồng thời hoặc idempotent mà luật nghiệp vụ nêu. Request bị từ chối thì kiểm DB không đổi.
- Tên test bắt đầu bằng mã luật khi có, ví dụ `it('BR-CRT-05: ...')`.
- Đồng thời: request song song thật (`Promise.all`), assertion trên trạng thái cuối.
- Không sửa `src/`. Test lộ lỗi thì không sửa lỗi: ghi vào `report.md` (route, input, status thực tế, status đúng theo contract hoặc luật), mở ticket follow-up trong `docs/supporting/plan/tasks/todo/`, và để test đó ở `it.skip` có ghi số ticket follow-up để CI không đỏ.
- Kiểm tra trước khi xong: `npm run lint`, `npm run typecheck`, `npm run test:e2e -- <file>`, `npm run test:e2e`, rồi `npm run e2e:contract-report`: operation trong phạm vi ticket không còn ở bảng (a) hay (b). CI xanh.
- `report.md`: danh sách case, kết quả, lỗi tìm thấy kèm ticket follow-up.

### Tiêu chí nghiệm thu

- [ ] Job `e2e-test` có service PostgreSQL và Redis, chạy migrate deploy, kiểm drift, seed, `test:e2e` trên mọi PR; `build` vẫn `needs` nó.
- [ ] `report.md` có output branch protection của `dev` và `main`, hoặc ghi rõ ai cần bật `e2e-test` thành required check.
- [ ] Step summary của CI có báo cáo operation; số liệu lần chạy đầu ghi trong `report.md` làm baseline cho 59–64.
- [ ] `scripts/e2e-contract-coverage.spec.ts` đạt trong `npm test`.
- [ ] `checkout.e2e-spec.ts` dùng builder chung; 4 test giữ nguyên và đạt.
- [ ] Không đổi file nào trong `src/`; Swagger diff rỗng.
- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e`, `format:check` đạt.

## Kết quả

### Report: 58 e2e chặn merge trong CI và báo cáo operation chưa có e2e (`report.md`)

#### Đã làm

- `ci.yml`, job `e2e-test`: thêm service Redis (`redis:8-alpine`, health check `redis-cli ping`) và `REDIS_URL`; sau `test:e2e` chạy `npm run e2e:contract-report -- --summary "$GITHUB_STEP_SUMMARY"` với `if: always()`, chỉ báo cáo. `build` vẫn `needs` `e2e-test`.
- `test/support/contract-operation-recorder.ts` ghi `{ method, route, status }` của từng request khớp route vào `.e2e-contract/operations.jsonl`; gắn trong `createTestApp` và hai spec auth tự dựng app. `test/support/e2e-global-setup.ts` xoá file đầu mỗi lần chạy. `/.e2e-contract` trong `.gitignore`.
- `scripts/e2e-contract-coverage.ts` (`npm run e2e:contract-report`, cờ `--summary`, `--strict`); phần thuần có unit test `scripts/e2e-contract-coverage.spec.ts`.
- Builder dùng chung: `test/support/test-accounts.ts`, `catalog-fixtures.ts`, `voucher-fixtures.ts`. `checkout.e2e-spec.ts` dùng ba builder; 4 test giữ nguyên assertion.
- Tài liệu: `docs/canonical/testing/strategy.md` mục "Lệnh và CI", dòng `ci.yml` trong `CONTRIBUTING.md`.
- Không đổi file nào trong `src/`.

#### Case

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

#### Branch protection

`gh api repos/LuongCongThanh/be-demo/branches/<branch>/protection` ngày 2026-12-02:

```text
dev:  {"checks":["agent-config","build","commit-message-policy","docs-links","e2e-test","lint","openapi-contract","typecheck","unit-test","pr-body / template-sections","pr-title / conventional-title"],"strict":false}
main: {"checks":["agent-config","build","commit-message-policy","conventional-title","docs-links","e2e-test","lint","openapi-contract","template-sections","typecheck","unit-test"],"strict":false}
```

`e2e-test` đã là required check ở cả `dev` và `main`; không cần đổi settings.

#### Baseline cho 59–64

Lần chạy đầu (local, 2026-12-02): **58/102 operation có happy path**, 43 chưa được gọi lần nào, 1 chỉ có status ≥ 400. Bảng đầy đủ:

##### Operation của contract chưa có e2e

###### Chưa được gọi (43)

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

###### Chỉ có status ≥ 400 (1)

| operationId                           | Method | Path                                         | Tag                   |
| ------------------------------------- | ------ | -------------------------------------------- | --------------------- |
| `ProductController_findOneVariant_v1` | GET    | `/api/v1/products/{id}/variants/{variantId}` | Storefront — Products |

58/102 operation có happy path.
