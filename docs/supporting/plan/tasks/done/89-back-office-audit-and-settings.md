---
status: done
pr: #341
blocked-by:
  - 94-two-fixed-roles
  - 28-cod-checkout
  - 51-order-stock-movements-and-inventory-history
---

# Audit back-office, Cấu hình vận hành và lịch sử thay đổi

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 113 (cùng module, phạm vi nhỏ). Phần riêng của Ticket 89 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**Blocked by:** 51-order-stock-movements-and-inventory-history (cùng sửa các route `/admin/inventory/...`; map COD quyết định 15)

**Nguồn:** [ADR 0005](../../../../canonical/adr/0005-four-actor-authorization-model.md) mục Hệ quả: "mọi thao tác ghi back-office được ghi audit (ai, lúc nào, trước/sau)". Ticket 85 phát hiện chỉ `identity` ghi.

### Vấn đề

`audit_logs` (`AuditLog` port ở `src/infrastructure/audit/audit-log.port.ts:18`) chỉ được ghi ở `identity`:

- `identity/access/application/access.service.ts:76,119,139` (`role.create|update|delete`).
- `identity/access/application/account-role.service.ts:52,82` (`account.role.assign|remove`).

  Ticket [94](../done/94-two-fixed-roles.md) gỡ Vai trò tuỳ biến (ADR 0022), nên hai nguồn `role.*` và `account.role.*` ở trên sẽ biến mất; Ticket này không cần giữ chúng. Ticket [101](../done/101-back-office-customers.md) thêm audit `customer.disable|enable`.

- `identity/internal-account/application/internal-account.service.ts:69,102,139` (tạo, đổi tên, khoá/mở Tài khoản nội bộ).

Các route ghi sau không ghi audit:

| Module                  | Route ghi                                                                                                                                                                                      | Controller                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Danh mục                | `POST /admin/categories`, `PATCH /admin/categories/:id`, `DELETE /admin/categories/:id`, `POST :id/translation/retry`, `PATCH :id/translations/:locale`, `POST :id/translations/:locale/retry` | `catalog/category/admin/controllers/admin-category.controller.ts:59-126`            |
| Ảnh Danh mục            | `PATCH /admin/categories/:id/images/:slot`                                                                                                                                                     | `admin-category-image.controller.ts:39`                                             |
| Ngôn ngữ Danh mục       | `PATCH /admin/languages/:locale`                                                                                                                                                               | `admin-category-language.controller.ts:25`                                          |
| Sản phẩm, Biến thể, ảnh | `POST/PATCH /admin/products…`, `archive`, `unarchive`, `variants…`, `POST /admin/products/:id/images`, `PATCH`/`DELETE …/images/:imageId`                                                      | `catalog/product/admin/controllers/admin-product.controller.ts:70-209`              |
| Size, Màu               | `POST/PATCH /admin/sizes…`, `POST/PATCH /admin/colors…`                                                                                                                                        | `catalog/product-option/admin/controllers/admin-product-option.controller.ts:30-65` |
| Giá khuyến mãi          | `POST /admin/products/:productId/sale-prices`, `PATCH /admin/sale-prices/:id`, `POST …/end`, `DELETE /admin/sale-prices/:id`                                                                   | `catalog/pricing/admin/controllers/admin-sale-price.controller.ts:31-66`            |
| Voucher                 | `POST /admin/vouchers`, `PATCH /admin/vouchers/:id`, `DELETE /admin/vouchers/:id`                                                                                                              | `voucher/admin/controllers/admin-voucher.controller.ts:41-63`                       |
| Tồn kho                 | `POST /admin/inventory/:variantId/adjust`, `POST :variantId/counts`, `POST counts/:countId/confirm`                                                                                            | `inventory/admin/controllers/inventory.controller.ts:22-40`                         |

Route `presign` (`POST …/images/presign`) không ghi DB nên không cần audit. Tồn kho đã có sổ biến động (`inventory_movements`, có `actor_user_id`); phiếu kiểm kê cũng lưu người tạo. Người dùng chốt 07/12/2026 rằng các bản ghi này là audit của Tồn kho, nên Ticket này không ghi `audit_logs` cho ba route Tồn kho.

### Hành vi mong đợi

- Mỗi route ghi ở bảng trên ghi đúng một dòng `audit_logs` cho mỗi bản ghi bị đổi, **trong cùng transaction** với thay đổi, qua `AuditLog.record(entry)` (không dùng chữ ký cũ `record(tx, entry)`).
- `action` theo dạng đang dùng (`<entity>.<verb>`, ví dụ `product.update`, `voucher.delete`); `before`/`after` chỉ gồm trường đổi; có `actor_user_id` và `request_id`.
- Request bị từ chối (lỗi validate, `409`, `403`) hoặc rollback không để lại dòng audit.

### Việc cần làm

- [x] Inject `AuditLog` vào service ghi của từng module trong bảng; ghi audit trong `TransactionRunner.run()` hiện có.
- [x] Chốt `entity_type`, `action` cho từng route; ghi danh sách trong `report.md`.
- [x] `PATCH /admin/languages/:locale`: `audit_logs.entity_id` là `uuid` nhưng khoá của `category_languages` là `locale`. Người dùng chọn **A** ngày 07/12/2026: migration đổi `entity_id` sang `text`, rồi ghi audit với `entity_id` = `locale`. Các phương án đã cân nhắc:
  - **A. Đổi `entity_id` sang `text`** (đề xuất): migration `ALTER COLUMN … TYPE text`, dữ liệu uuid cũ giữ nguyên dạng chuỗi, index `(entity_type, entity_id)` dựng lại. Dùng được cho mọi khoá không phải uuid sau này, ví dụ Cấu hình vận hành của Ticket 113 (khoá theo tên). Mất kiểm tra kiểu uuid ở DB; service vẫn truyền id đúng kiểu.
  - **B. Thêm khoá uuid cho `category_languages`**, giữ `locale` unique: API không đổi, `audit_logs` không đổi. Mỗi bảng khoá bằng chuỗi sau này phải làm lại việc này.
  - **C. Không đổi schema**: `entity_id` = uuid cố định cho "ngôn ngữ", `locale` để trong `before`/`after`. Không lọc audit theo từng ngôn ngữ bằng index được.
  - Dịch Danh mục theo `:locale` (`PATCH /admin/categories/:id/translations/:locale`) không vướng: `entity_id` là id Danh mục, `locale` ghi trong `after`.
- [x] Tồn kho: người dùng chốt 07/12/2026 rằng sổ biến động `inventory_movements` là audit của Tồn kho (có `actor_user_id`, `reason`, số trước/sau, `created_at`); không ghi thêm `audit_logs`. Đã ghi vào ADR 0005 mục Trạng thái triển khai.
- [x] Sửa ADR 0005 mục Trạng thái triển khai khi xong; cập nhật [05-auth-security.md](../../../../canonical/architecture/05-auth-security.md) nếu nó liệt kê phạm vi audit.

### Tiêu chí hoàn tất

- [x] Mọi route ghi trong bảng (trừ hai mục chờ người dùng quyết) tạo đúng một dòng audit khi thành công và không tạo dòng nào khi bị từ chối.
- [x] Response và Swagger không đổi; `openapi:write` diff rỗng.
- [x] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt.

### Ngoài phạm vi

- API đọc audit log cho CMS: [Ticket 89 (gộp 113)](89-back-office-audit-and-settings.md).
- Audit cho thao tác đơn hàng của Staff: [Ticket 33](../todo/33-staff-order-operations.md), [Ticket 53](../done/53-staff-cod-order-operations.md) tự ghi khi thêm route.
- Bỏ chữ ký cũ `record(tx, entry)`: [Ticket 56](../wontfix/56-application-boundary-cleanup.md).

### Cách kiểm thử

Theo [testing/strategy.md](../../../../canonical/testing/strategy.md):

- Unit application: service ghi gọi `AuditLog.record` đúng một lần với `action`, `before`/`after` đúng, dùng fake in-memory của port; không gọi khi service ném lỗi.
- API (`test/admin/<module>/*.e2e-spec.ts`): sau mỗi request ghi thành công, đọc `audit_logs` theo `entity_id` và kiểm `action`, `actor_user_id`; request bị từ chối thì đếm lại `audit_logs` không đổi ("Assertion kiểm cả tác động bị cấm").
- Integration DB: lỗi sau khi ghi audit trong cùng transaction làm rollback cả dòng audit.

### Phần gộp từ Ticket 113: Cấu hình vận hành và lịch sử thay đổi

**Nguồn:** US-1002, business/02 §3.2, Ticket 36.

- [x] Chỉ Admin xem và sửa Phí ship dự phòng, Ngưỡng miễn phí ship và Hạn mức COD, qua Quyền `ADMINISTRATION_SETTINGS_VIEW` và `ADMINISTRATION_SETTINGS_MANAGE` (tên chốt 2026-12-02). Quản lý shop không có hai Quyền này; Quyền tính từ `AccountType` (Ticket [94](../done/94-two-fixed-roles.md)).
- [x] Mỗi lần sửa cấu hình ghi giá trị trước/sau, người thực hiện và thời điểm; Admin đọc được lịch sử thay đổi cấu hình qua `GET /admin/settings/history`.
- [x] Admin đọc được audit log back-office qua `GET /admin/audit-logs`; thao tác xem không ghi audit. Phần này Ticket [89](89-back-office-audit-and-settings.md) giao cho Ticket 36 từ trước khi tách.
- [ ] Ánh xạ phường/xã GHN chỉ Admin sửa, nhưng thuộc Ticket [32](../todo/32-ghn-fulfillment.md) (US-1004), không thuộc task này.
- [x] Giá trị mới chỉ áp dụng cho Tính thử tạo sau đó; Tính thử cũ bị lệch theo ADR 0013.
- [x] Giữ thời gian Giữ hàng và hạn link thanh toán cố định; không đưa thông tin doanh nghiệp hoặc chính sách tĩnh vào Settings.
- [x] Cập nhật quyền, API, audit và test cho các vai trò được phép.

## Kết quả

- PR #341. Mỗi route ghi back-office thành công ghi đúng một dòng `audit_logs` trong cùng transaction; `before`/`after` chỉ gồm trường đổi, thao tác không đổi gì ghi `{}`/`{}`; yêu cầu bị từ chối không ghi; lỗi sau khi ghi rollback cả dòng audit (`test/system/audit-log-rollback.e2e-spec.ts`). Route presign ảnh không ghi DB nên không ghi audit.
- `action` theo route: `category.create/update/delete/translation-retry/translation-update`, `category.image-update`, `category-language.update` (`entity_id` = locale); `product.*`, `variant.*`, `product-image.*` (11 route); `size.create/update`, `color.create/update`; `sale-price.create/update/end/delete`; `voucher.create/update/delete`; `fabric.*`, `style-option.*`, `size-chart-row.upsert/delete`, `suit.components-set`, `product.fabrics-set`; `setting.update` (`entity_id` = key).
- Migration `20261222090000_audit_log_text_entity_id` đổi `audit_logs.entity_id` sang `text` (phương án A). Response và Swagger của route cũ không đổi; `openapi.json` chỉ thêm 4 operation của phần gộp 113.
- Phần gộp 113: bảng `settings` (migration `20261222130000_settings`) với `shipping.fallback_fee`, `shipping.free_threshold`, `cod.max_order_total`, mặc định bằng hằng số cũ; `GET/PATCH /admin/settings`, `GET /admin/settings/history`, `GET /admin/audit-logs` (lọc actor, entity, khoảng thời gian; đọc không ghi audit). Quyền `ADMINISTRATION_SETTINGS_VIEW`, `ADMINISTRATION_SETTINGS_MANAGE`, `ADMINISTRATION_AUDIT_LOG_VIEW` chỉ cho Admin (người dùng chốt `ADMINISTRATION_AUDIT_LOG_VIEW`, đọc audit log làm ngay trong Ticket này).
- Checkout đọc ba giá trị qua Port `CheckoutSettings` ([ADR 0036](../../../../canonical/adr/0036-checkout-reads-settings-through-port.md)); hạn mức COD vào fingerprint, nên đổi cấu hình sau Tính thử làm đặt đơn `409`.
- Kiểm: build, typecheck, lint đạt; unit 975/975; e2e 616 passed / 2 skipped (TC-AUD-001..019, TC-SET-001..008). Báo cáo giao Ticket: `.delivery/tickets/89-back-office-audit-and-settings/`.

Còn lại:

- Ánh xạ phường/xã GHN: [Ticket 32](../todo/32-ghn-fulfillment.md) (US-1004).
- `AdminSalePriceService.update` đọc ngoài transaction (có từ trước): sửa đồng thời có thể mất cập nhật và `before` của audit theo lần đọc cũ.
