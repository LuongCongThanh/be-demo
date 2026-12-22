# 89-back-office-audit-and-settings: Plan

Spec: [89-back-office-audit-and-settings-spec.md](89-back-office-audit-and-settings-spec.md) (decisions and questions: spec section 5). Mode: full.

Mẫu: service nhận AuditLog, gọi record(entry) trong TransactionRunner.run() sau khi ghi; controller truyền actorUserId.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC06, AC01, AC03 | migration, `schema.prisma`, service category, size/color, fake audit | category/product-option specs | TC-AUD-001..004, 008, 009 | — |
| S2 | AC02 | `admin-product*.service.ts` | product specs | TC-AUD-005..007 | S1 |
| S3 | AC13 | fabric, style-option, size-chart, `admin-suit`, `admin-product-fabric` services | specs cùng tên | TC-AUD-014..019 | S1 |
| S4 | AC04, AC05 | `admin-sale-price.service.ts`, `admin-voucher.service.ts` | specs cùng tên | TC-AUD-010..013 | S1 |
| S5 | AC08, AC09, AC10, AC11, AC12 | `administration/{settings,audit}/`, `permission.enum.ts`, migration, composition, calculator | `settings.service.spec.ts`, `checkout.spec.ts` | TC-SET-001..008 | S1 |
| S6 | AC07 | `openapi.json`, ADR 0005, `05-auth-security.md` | — | — | S2, S3, S4, S5 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC06 | prisma/schema/schema.prisma, prisma/migrations/<ts>_audit_log_text_entity_id/migration.sql, 11-database.md | entity_id → text, dựng lại index (entity_type, entity_id) | — | — |
| AC01 | admin-category.service.ts, admin-category-translation.service.ts, admin-category-image.service.ts, category-language.service.ts, admin-category.controller.ts, admin-category-image.controller.ts, admin-category-language.controller.ts, category-core.module.ts, category-audit.ts, category-test-providers.ts; spec cũ: admin-category-content.service.spec.ts, admin-category-removal.service.spec.ts, category-language-race.spec.ts | category.create/update/delete/translation-retry/translation-update, category.image-update, category-language.update (entity_id = locale) | — | — |
| AC02 | admin-product.service.ts, admin-product-variant.service.ts, admin-product-image.service.ts, admin-product.controller.ts, product-image-docs.decorator.ts, catalog.module.ts, product-audit.ts, product-test-services.ts, product-response-services.ts, admin-product.service-lifecycle.spec.ts | product.*, variant.*, product-image.* (11 route) | — | — |
| AC03 | catalog/product-option/services/product-option.service.ts, admin-product-option.controller.ts | thêm runner; size.create/update, color.create/update | — | — |
| AC04 | catalog/pricing/services/admin-sale-price.service.ts, admin-sale-price.controller.ts | sale-price.create/update/end/delete | — | — |
| AC05 | voucher/services/admin-voucher.service.ts, admin-voucher.controller.ts, voucher/voucher.module.ts | voucher.create/update/delete | — | — |
| AC13 | admin-product-fabric.service.ts, fabric-image.service.ts, style-option.service.ts, style-option-image.service.ts, size-chart.service.ts, admin-suit.service.ts, fabric-audit.ts, style-option-audit.ts, size-chart-audit.ts, admin-fabric.controller.ts, admin-fabric-image.controller.ts, admin-style-option.controller.ts, admin-size-chart.controller.ts, admin-suit-component.controller.ts, admin-product-fabric.controller.ts | fabric.*, style-option.*, size-chart-row.upsert/delete, suit.components-set, product.fabrics-set | — | — |
| AC08 | prisma-settings.repository.ts, update-setting.dto.ts, setting-response.dto.ts, administration.module.ts, administration.service.ts, permission.enum.ts, role-permissions.spec.ts, generate-oxlint-boundaries.ts, oxlint.json, api-tags.ts, schema.prisma, identity.prisma, migration settings, administration.md, traceability.md | GET /admin/settings, PATCH /admin/settings/:key | — | thiếu dòng → mặc định |
| AC09 | settings.service.ts, admin-settings.controller.ts | audit setting.update (entity_id = key); GET /admin/settings/history | — | lịch sử rỗng → [] |
| AC10 | prisma-audit-log.repository.ts, audit-log.model.ts, audit.service.ts, admin-audit-logs.controller.ts, audit-log-query.dto.ts, audit-log-response.dto.ts | GET /admin/audit-logs (AUDIT_LOG_VIEW), lọc, phân trang | — | rỗng → [] |
| AC11 | checkout-settings.port.ts, src/composition/checkout-settings.module.ts, checkout-calculator.service.ts, place-cod-order.service.ts, checkout-response.mapper.ts, checkout.model.ts, app.module.ts, ADR 0036-checkout-reads-settings-through-port.md, 01-system.md | calculator đọc ba giá trị, đưa codLimit vào calculation + fingerprint | — | — |
| AC12 | settings/models/setting-keys.ts | chỉ ba key; key khác → 400 | — | — |
| AC07 | docs/openapi/openapi.json, ADR 0005, 05-auth-security.md | sinh lại, chỉ thêm 4 operation; ADR 0005 Trạng thái triển khai | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| src/infrastructure/audit/testing/in-memory-audit-log.ts (mới) | fake dùng chung | file mới | spec catalog, voucher, administration |
| src/common/utils/audit-changes.util.ts (mới) | diff before/after | mới | service ghi audit |
| src/security/contracts/permission.enum.ts | 3 Quyền mới | không đổi Quyền cũ; không thêm vào STAFF_PERMISSIONS | guard, role-permissions.spec.ts |
| schema.prisma (AuditLog.entityId) | AC06 | uuid cũ giữ dạng chuỗi | mọi nơi ghi audit |

## 2. Tests per AC

Test design: .delivery/89-back-office-audit-and-settings/test-design.json.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC06 | category-language.service.spec.ts (mới): ghi entityId = locale<br>categories.e2e-spec.ts: TC-AUD-003 PATCH /admin/languages/es ghi entity_id = es | — | — | — |
| AC01 | admin-category.service.spec.ts, admin-category-translation.service.spec.ts, admin-category-image.service.spec.ts: ghi một lần với action, before/after đúng; lỗi → không ghi<br>categories.e2e-spec.ts: TC-AUD-001 mỗi route ghi một dòng có actor_user_id, request_id; TC-AUD-002 400/409/403 không thêm dòng<br>audit-log-rollback.e2e-spec.ts: TC-AUD-004 lỗi sau record rollback cả dòng audit | — | — | — |
| AC02 | spec cùng tên: ghi đúng, lỗi không ghi<br>products.e2e-spec.ts: TC-AUD-005 Sản phẩm, Biến thể; TC-AUD-006 bị từ chối không ghi<br>product-images.e2e-spec.ts: TC-AUD-007 thêm/sửa/xoá ảnh, presign không ghi | — | — | — |
| AC03 | spec cùng tên: ghi đúng, lỗi không ghi<br>admin-sizes-colors.e2e-spec.ts: TC-AUD-008 ghi; TC-AUD-009 409 trùng không ghi | — | — | — |
| AC04 | admin-sale-price.service.spec.ts<br>sale-prices.e2e-spec.ts: TC-AUD-010 ghi 4 route; TC-AUD-011 409 chồng khoảng không ghi | — | — | — |
| AC05 | admin-voucher.service.spec.ts (mới)<br>vouchers.e2e-spec.ts: TC-AUD-012 ghi 3 route; TC-AUD-013 409 mã trùng không ghi | — | — | — |
| AC13 | spec cùng tên service<br>TC-AUD-014 Vải, 015 Style option, 016 Size chart, 017 Suit, 018 Vải của SP (e2e cùng tên feature); TC-AUD-019 bị từ chối không ghi | — | — | — |
| AC07 | step:script:swagger; npm run openapi:write chỉ thêm 4 operation | — | — | — |
| AC08 | settings.service.spec.ts: thiếu dòng → mặc định<br>settings.e2e-spec.ts: TC-SET-001 Admin xem, sửa; TC-SET-002 Quản lý shop 403 | — | — | — |
| AC09 | settings.service.spec.ts: ghi before/after, actor<br>settings.e2e-spec.ts: TC-SET-003 lịch sử có trước/sau, người, thời điểm, mới nhất trước | — | — | — |
| AC10 | audit-logs.e2e-spec.ts: TC-SET-004 lọc actor, entity, khoảng thời gian; TC-SET-005 GET không thêm dòng; TC-SET-006 Quản lý shop 403 | — | — | — |
| AC11 | checkout.spec.ts: Tính thử dùng giá trị cấu hình; đổi giá trị sau Tính thử → 409<br>checkout.e2e-spec.ts: TC-SET-007 sửa ngưỡng → Tính thử mới đổi phí ship, Tính thử cũ đặt đơn 409 | — | — | — |
| AC12 | settings.service.spec.ts: biên giá trị (−1, 0, 1, MAX_SAFE_INTEGER, +1), key lạ<br>settings.e2e-spec.ts: TC-SET-008 key hold.minutes → 400 | — | — | — |

## 6. Test → evidence map

`.delivery/89-back-office-audit-and-settings/evidence-map.json`: mỗi TC → AC của nó; AC07 → `step:script:swagger`.
