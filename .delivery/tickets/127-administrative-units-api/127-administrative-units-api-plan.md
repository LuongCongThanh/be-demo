# 127-administrative-units-api: Plan

Spec: [127-administrative-units-api-spec.md](127-administrative-units-api-spec.md). Mode: full.

Luật: prisma-conventions (`created_at`/`updated_at`, `@@map`); module-architecture §7 thêm cạnh `checkout`, `user-profile` → `fulfillment`, §9 luật 5; strategy *Tên test*, fake cho port; traceability BR-ORD-04 gắn 127.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC04, AC05, AC07 | hai migration, `prisma/administrative-units/`, module `fulfillment`, `app.module.ts` | `administrative-unit.service.spec.ts`, `administrative-units-sql.spec.ts` | TC-ADM-001..006 | — |
| S2 | AC06, AC08, AC09 | `fulfillment.service.ts` (caller), checkout, user-profile, fixture, tài liệu | `fulfillment.service.spec.ts`, `checkout.spec.ts`, `customer-profile.service.spec.ts` | TC-ADM-007..009 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | prisma/schema/schema.prisma, prisma/migrations/20261224090000_administrative_units/migration.sql | model `Province`, `Ward`; FK RESTRICT | — | — |
| AC02 | prisma/administrative-units/administrative-units.json, prisma/administrative-units/LICENSE, prisma/administrative-units/README.md, prisma/administrative-units/administrative-units-sql.ts, prisma/administrative-units/administrative-units-sql.spec.ts, prisma/administrative-units/cli.ts, prisma/migrations/20261224090100_administrative_units_data/migration.sql, test/system/administrative-units-migration.e2e-spec.ts, docs/canonical/conventions/prisma-conventions.md | JSON ghi nguồn; SQL upsert rồi tắt đơn vị ngoài danh mục | — | — |
| AC03 | src/modules/fulfillment/models/administrative-unit.model.ts, src/modules/fulfillment/services/contracts/administrative-unit.repository.ts, src/modules/fulfillment/services/administrative-unit.service.ts, src/modules/fulfillment/services/administrative-unit.service.spec.ts, src/modules/fulfillment/data/prisma-administrative-unit.repository.ts, src/modules/fulfillment/testing/in-memory-administrative-unit.repository.ts, src/modules/fulfillment/storefront/controllers/province.controller.ts, src/modules/fulfillment/storefront/dto/administrative-unit-response.dto.ts, src/modules/fulfillment/fulfillment.module.ts, src/app.module.ts, src/common/swagger/api-tags.ts, test/storefront/fulfillment/provinces.e2e-spec.ts | danh sách tỉnh đang hoạt động, collator `vi` (Q8) | — | — |
| AC04 | các file AC03 | danh sách phường của tỉnh | — | 404 `Province not found` |
| AC05 | src/modules/fulfillment/storefront/controllers/province.controller.ts, test/storefront/fulfillment/provinces-rate-limit.e2e-spec.ts, docs/canonical/architecture/03-api.md | header đặt sau service vì `@Header` gắn cả vào 404 (Q9); `@Throttle` (Q10) | — | 429, 503 |
| AC06 | src/modules/fulfillment/services/fulfillment.service.ts, src/modules/fulfillment/services/fulfillment.service.spec.ts, src/common/errors/business-errors.ts, src/modules/checkout/checkout.module.ts, src/modules/checkout/services/checkout-quote.service.ts, src/modules/checkout/services/checkout.spec.ts, src/modules/checkout/storefront/controllers/checkout.controller.ts, src/modules/checkout/storefront/dto/create-checkout-quote.dto.ts, src/modules/user-profile/user-profile.module.ts, src/modules/user-profile/services/customer-profile.service.ts, src/modules/user-profile/services/customer-profile.service.spec.ts, src/modules/user-profile/storefront/controllers/me-addresses.controller.ts, src/modules/user-profile/storefront/dto/customer-address.dto.ts, oxlint.json | `assertDeliveryArea` trước khi tính hoặc ghi | — | 400 `invalid_province`, `invalid_ward` |
| AC07 | docs/openapi/openapi.json | `npm run openapi:write` | — | — |
| AC08 | src/modules/checkout/services/admin-orders.service.spec.ts, src/modules/checkout/services/buyer-orders.service.spec.ts, test/admin/checkout/admin-orders.e2e-spec.ts, test/admin/inventory/inventory-list.e2e-spec.ts, test/admin/inventory/inventory.e2e-spec.ts, test/storefront/catalog/suits.e2e-spec.ts, test/storefront/checkout/buyer-orders.e2e-spec.ts, test/storefront/checkout/checkout-voucher.e2e-spec.ts, test/storefront/checkout/checkout.e2e-spec.ts, test/storefront/user-profile/me-addresses.e2e-spec.ts, test/support/cod-order-fixtures.ts, test/support/reservation-fixtures.ts, test/system/checkout-order-number.e2e-spec.ts, test/system/checkout-race.e2e-spec.ts, test/system/cod-collections-migration.e2e-spec.ts, test/system/cod-receivable-rollback.e2e-spec.ts, test/system/cod-receivable.e2e-spec.ts, test/system/sale-price-lock-order.e2e-spec.ts | đổi sang `26740` | — | — |
| AC09 | docs/canonical/architecture/modules/fulfillment.md, docs/canonical/architecture/11-database.md, docs/canonical/architecture/01-system.md, docs/canonical/architecture/modules/user-profile.md, docs/canonical/architecture/modules/ordering.md, docs/canonical/architecture/README.md, README.md, .claude/rules/module-architecture.md, docs/canonical/adr/0008-redis-outage-degrades-not-unready.md, docs/canonical/conventions/module-architecture-conventions.md, docs/canonical/adr/0025-optional-error-code-for-client-branching.md, docs/canonical/testing/traceability.md, docs/supporting/plan/README.md, docs/supporting/plan/tasks/todo/32-ghn-fulfillment.md, docs/supporting/plan/tasks/todo/127-administrative-units-api.md | theo code; bỏ FK (Q3) | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| prisma/schema/schema.prisma | model mới | chỉ thêm | Prisma Client |
| src/common/errors/business-errors.ts | `ERROR_CODES` là danh sách duy nhất (ADR 0025) | chỉ thêm hai mã | filter, OpenAPI |
| src/app.module.ts, src/common/swagger/api-tags.ts | đăng ký module và tag mới | chỉ thêm | app |

## 2. Tests per AC

Test design: `.delivery/127-administrative-units-api/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | administrative-units-sql.spec.ts: mọi phường thuộc một tỉnh trong file<br>administrative-units-migration.e2e-spec.ts: TC-ADM-001 FK từ chối phường của tỉnh không có | — | — | — |
| AC02 | administrative-units-sql.spec.ts: đủ số lượng, mã duy nhất; migration khớp file dữ liệu<br>administrative-units-migration.e2e-spec.ts: TC-ADM-002 chạy lại không trùng, tắt đơn vị bị bỏ | — | — | — |
| AC03 | administrative-unit.service.spec.ts: lọc hoạt động, thứ tự<br>provinces.e2e-spec.ts: TC-ADM-003 200 không cần Bearer, 34 mục `{ code, name }` | — | — | — |
| AC04 | administrative-unit.service.spec.ts: tỉnh không có, tỉnh ngừng → lỗi 404<br>provinces.e2e-spec.ts: TC-ADM-004 phường của tỉnh; 404 | — | — | — |
| AC05 | provinces.e2e-spec.ts: TC-ADM-005 200 có `Cache-Control`, 404 không có<br>provinces-rate-limit.e2e-spec.ts: TC-ADM-006 lần 120 là 200, lần 121 là 429 | — | — | — |
| AC06 | fulfillment.service.spec.ts: bảng quyết định tỉnh × phường<br>checkout.spec.ts: mã sai → không lưu Tính thử<br>customer-profile.service.spec.ts: mã sai → không ghi<br>checkout.e2e-spec.ts: TC-ADM-007 quote 400 kèm `code`<br>me-addresses.e2e-spec.ts: TC-ADM-008 POST và TC-ADM-009 PATCH 400 kèm `code` | — | — | — |
| AC07 | provinces.e2e-spec.ts: gọi hai path không cần Bearer (`step:script:swagger`, `step:script:e2e-contract-report`) | — | — | — |
| AC08 | administrative-units-sql.spec.ts: có `26740`, không có `26734` (`step:tests`, `step:e2e`) | — | — | — |
| AC09 | — (`step:script:conventions`, review) | — | — | — |

## 4. Shared-environment writes (approved at G1)

| # | Action | Account | Target | Irreversible? |
| --- | --- | --- | --- | --- |
| 1 | `prisma migrate deploy` | DB local | DB test `be_demo_test` | không (reset được) |

## 6. Test → evidence map

`.delivery/127-administrative-units-api/evidence-map.json`: TC-ADM-001 → AC01; 002 → AC02; 003 → AC03; 004 → AC04; 005, 006 → AC05; 007..009 → AC06; các `step:` ở bảng trên → AC07..AC09.
