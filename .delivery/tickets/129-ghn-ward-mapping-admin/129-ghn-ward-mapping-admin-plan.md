# 129-ghn-ward-mapping-admin: Plan

Spec: [129-ghn-ward-mapping-admin-spec.md](129-ghn-ward-mapping-admin-spec.md) (quyết định: spec mục 5). Mode: full.

Luật: prisma-conventions (`ghn_ward_mappings` có `created_at`/`updated_at`, `@@map` số nhiều, FK có index); module-architecture §7: không cạnh mới, `checkout ──> fulfillment` đã có; §9 luật 5: `checkout` chỉ import `fulfillment.module.js`, `fulfillment.service.js`; strategy *Tên test*: tên test mở đầu `US-1004`, port GHN có fake, e2e route ở `test/admin/checkout/`; traceability: dòng US-1004 (A, I) ghi 129, kịch bản "Admin xem phường/xã chưa ánh xạ sang GHN và số đơn bị ảnh hưởng; cập nhật ánh xạ hợp lệ để tiếp tục xử lý", ô PASS ghi ở commit đóng; API lỗi: một e2e mỗi dòng (400, 401, 403, 404, 503); đổi `FulfillmentModule` mà worker import nên gate chạy cả spec worker. Đổi tên migration sau rebase cuối nếu `dev` có migration mới hơn.

Thiết kế: khớp tên là hàm thuần trong `models/`. `GhnWardSyncService` (tiến trình riêng, `npm run ghn:sync-wards`) ghi dòng tự động; `GhnWardMappingService` cho Admin. `checkout` ghép số đơn có Cờ với danh sách của `fulfillment`, gọi GHN ngoài giao dịch rồi ghi ánh xạ và audit trong một giao dịch.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01 | schema, migration, khớp tên, danh mục GHN, lệnh đồng bộ | `ghn-ward-mapping.model.spec.ts`, `ghn-ward-sync.service.spec.ts`, `ghn-http.client.spec.ts` | TC-SHP-033, TC-SHP-034 | — |
| S2 | AC02, AC03, AC04 | Quyền, route Admin, lý do của Cờ, tên GHN khi tạo Vận đơn, tài liệu | `ghn-ward-mapping.service.spec.ts`, `ghn-ward-mappings.service.spec.ts`, `shipment-creation.service.spec.ts`, `handover-completion.service.spec.ts`, `role-permissions.spec.ts` | TC-SHP-035..040 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | schema.prisma, identity.prisma, 20261228090000_ghn_ward_mappings/migration.sql, ghn-ward-mapping.model.ts, ghn-ward-mapping.repository.ts, prisma-ghn-ward-mapping.repository.ts, in-memory-ghn-ward-mapping.repository.ts, ghn-client.port.ts, ghn-http.client.ts, fake-ghn-client.ts, ghn-ward-sync.service.ts, fulfillment.module.ts, src/sync-ghn-wards.ts, src/sync-ghn-wards.module.ts, package.json, ghn-ward-mappings-migration.e2e-spec.ts, ghn-ward-sync.e2e-spec.ts | bảng, danh mục GHN v3 theo trang 200 dòng, đồng bộ (Q1, Q3, Q4, Q8) | — | GHN lỗi → thoát mã 1, chạy lại được |
| AC02 | ghn-ward-mapping.service.ts, fulfillment.service.ts, fulfillment.service.spec.ts, ghn-ward-mappings.service.ts, order-flag.repository.ts, prisma-order-flag.repository.ts, prisma-order-flag.repository.spec.ts, shipment-event-application.service.spec.ts, admin-ghn-ward-mappings.controller.ts, ghn-ward-mapping.dto.ts, checkout.module.ts, api-tags.ts, business-errors.ts, openapi.json, ghn-ward-mappings.e2e-spec.ts, create-test-app.ts | hai route (Q6–Q9) | — | 400; 404; 503 |
| AC03 | shipment.model.ts, shipment-creation.service.ts, shipment-polling.service.spec.ts, order-flag.model.ts, handover-completion.service.ts, ghn-ward-mapping-handover.e2e-spec.ts | tên GHN, `details.reason`, `verified_by`, audit (Q2, Q10, Q11) | — | — |
| AC04 | permission.enum.ts, role-permissions.spec.ts, fulfillment.md, ordering.md, 03-api.md, 05-auth-security.md, 08-operations.md, 11-database.md, 12-configuration.md, 01-system.md, README.md, 02-actors-permissions.md, 03-user-stories.md, traceability.md, 129-ghn-ward-mapping-admin.md | hai Quyền chỉ Admin (Q5), tài liệu | — | 401; 403 |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| test/support/create-test-app.ts | route PUT gọi GHN, spec cần GHN giả | không truyền `ghn` thì như cũ | `test/**/*.e2e-spec.ts` |
| src/security/contracts/permission.enum.ts | Quyền mới cho Admin | Quyền của STAFF không đổi | `role-permissions.ts`, guard |
| src/common/errors/business-errors.ts | mã lỗi `invalid_ghn_ward` | mã cũ không đổi | mọi service |

## 2. Tests per AC

Test design: `.delivery/129-ghn-ward-mapping-admin/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `ghn-ward-mapping.model.spec.ts`: hoa thường, vị trí dấu, `extension_names`, trùng, đơn vị ngừng; `ghn-ward-sync.service.spec.ts`: tạo, cập nhật dòng tự động, giữ dòng Admin, tỉnh không khớp, GHN lỗi; `ghn-http.client.spec.ts`: trang 200, `data: null`, 401<br>TC-SHP-033: cột, khoá ngoại, CHECK; TC-SHP-034: đồng bộ vào DB, chạy lại, giữ dòng Admin | — | — | — |
| AC02 | `ghn-ward-mapping.service.spec.ts`: ID hợp lệ, sai tỉnh, sai phường, GHN từ chối; `ghn-ward-mappings.service.spec.ts`: thứ tự, trang, audit; `prisma-order-flag.repository.spec.ts`: đếm theo phường<br>TC-SHP-035: danh sách chưa ánh xạ và số đơn; TC-SHP-036: lưu ánh xạ, phường rời danh sách; TC-SHP-037: 400, 404; TC-SHP-038: GHN không trả lời → 503, không ghi | — | — | — |
| AC03 | `shipment-creation.service.spec.ts`: tên GHN khi có ánh xạ, lý do theo ánh xạ và lỗi; `handover-completion.service.spec.ts`: `details.reason`<br>TC-SHP-039: GHN từ chối → Cờ có lý do → Admin ánh xạ (`verified_by`, audit) → bàn giao lại → `SHIPPING` bằng tên GHN | — | — | — |
| AC04 | `role-permissions.spec.ts`: STAFF không có, ADMIN có<br>TC-SHP-040: 401 không token, 403 STAFF và CUSTOMER trên cả hai route, không ghi gì | — | — | — |

Spec worker chạy kèm: `test/system/outbox.e2e-spec.ts`, `shipment-handover.e2e-spec.ts`, `shipment-handover-race.e2e-spec.ts`, `shipment-reconciliation.e2e-spec.ts`, `shipment-status.e2e-spec.ts`, `shipment-events-race.e2e-spec.ts`.

## 3. Test data (capability `real-api`)

Tắt. `FakeGhnClient` có danh mục giả; `cod-order-fixtures.ts` đặt đơn tới phường 26740.

## 6. Test → evidence map

`evidence-map.json`: TC-SHP-033..040 → AC theo bảng 2.
