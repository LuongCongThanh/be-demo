---
status: todo
pr:
blocked-by: []
---

# Ghi audit cho mọi thao tác ghi ở back-office

**Blocked by:** —

**Nguồn:** [ADR 0005](../../../../../canonical/adr/0005-four-actor-authorization-model.md) mục Hệ quả: "mọi thao tác ghi back-office được ghi audit (ai, lúc nào, trước/sau)". Ticket 85 phát hiện chỉ `identity` ghi.

## Vấn đề

`audit_logs` (`AuditLog` port ở `src/infrastructure/audit/audit-log.port.ts:18`) chỉ được ghi ở `identity`:

- `identity/access/application/access.service.ts:76,119,139` (`role.create|update|delete`).
- `identity/access/application/account-role.service.ts:52,82` (`account.role.assign|remove`).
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

Route `presign` (`POST …/images/presign`) không ghi DB nên không cần audit. Tồn kho đã có sổ biến động (`inventory_movements`, có `actor_user_id`) nhưng chưa ghi `audit_logs`.

## Hành vi mong đợi

- Mỗi route ghi ở bảng trên ghi đúng một dòng `audit_logs` cho mỗi bản ghi bị đổi, **trong cùng transaction** với thay đổi, qua `AuditLog.record(entry)` (không dùng chữ ký cũ `record(tx, entry)`).
- `action` theo dạng đang dùng (`<entity>.<verb>`, ví dụ `product.update`, `voucher.delete`); `before`/`after` chỉ gồm trường đổi; có `actor_user_id` và `request_id`.
- Request bị từ chối (lỗi validate, `409`, `403`) hoặc rollback không để lại dòng audit.

## Việc cần làm

- [ ] Inject `AuditLog` vào service ghi của từng module trong bảng; ghi audit trong `TransactionRunner.run()` hiện có.
- [ ] Chốt `entity_type`, `action` cho từng route; ghi danh sách trong `report.md`.
- [ ] `PATCH /admin/languages/:locale`: `audit_logs.entity_id` là `uuid` nhưng khoá của ngôn ngữ là `locale`. Dừng lại hỏi người dùng trước khi đổi schema; không tự đổi kiểu cột.
- [ ] Tồn kho: ghi `audit_logs` ngoài movement, hoặc nếu người dùng chấp nhận movement là audit của Tồn kho thì ghi quyết định đó vào ADR 0005 mục Trạng thái triển khai. Hỏi trước khi làm.
- [ ] Sửa ADR 0005 mục Trạng thái triển khai khi xong; cập nhật [05-auth-security.md](../../../../../canonical/architecture/05-auth-security.md) nếu nó liệt kê phạm vi audit.

## Tiêu chí hoàn tất

- [ ] Mọi route ghi trong bảng (trừ hai mục chờ người dùng quyết) tạo đúng một dòng audit khi thành công và không tạo dòng nào khi bị từ chối.
- [ ] Response và Swagger không đổi; `openapi:write` diff rỗng.
- [ ] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt.

## Ngoài phạm vi

- API đọc audit log cho CMS: [Ticket 36](../36-compliance-operations-reporting/spec.md).
- Audit cho thao tác đơn hàng của Staff: [Ticket 33](../33-staff-order-operations/spec.md), [Ticket 53](../53-staff-cod-order-operations/spec.md) tự ghi khi thêm route.
- Bỏ chữ ký cũ `record(tx, entry)`: [Ticket 56](../../wontfix/56-application-boundary-cleanup/spec.md).

## Cách kiểm thử

Theo [testing/strategy.md](../../../../../canonical/testing/strategy.md):

- Unit application: service ghi gọi `AuditLog.record` đúng một lần với `action`, `before`/`after` đúng, dùng fake in-memory của port; không gọi khi service ném lỗi.
- API (`test/admin/<module>/*.e2e-spec.ts`): sau mỗi request ghi thành công, đọc `audit_logs` theo `entity_id` và kiểm `action`, `actor_user_id`; request bị từ chối thì đếm lại `audit_logs` không đổi ("Assertion kiểm cả tác động bị cấm").
- Integration DB: lỗi sau khi ghi audit trong cùng transaction làm rollback cả dòng audit.
