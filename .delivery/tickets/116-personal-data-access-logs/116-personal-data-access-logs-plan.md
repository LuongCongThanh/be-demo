# 116-personal-data-access-logs: Plan

Spec: [116-personal-data-access-logs-spec.md](116-personal-data-access-logs-spec.md) (decisions and questions: spec section 5). Mode: full.

Mẫu: Port chung `DataAccessLog` như `AuditLog` (Q1); route đọc PII `await` lệnh ghi trước khi trả (Q3). Hàm trả chi tiết sau lệnh ghi (khoá/mở khoá, chuyển trạng thái đơn) không ghi (Q9).

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03, AC04, AC06 | migration, `compliance.prisma`, `src/infrastructure/data-access-log/`, env, adapter `user-profile`, `admin-orders.service.ts` | `phone-hmac.spec.ts`, `admin-order-search.spec.ts`, `admin-orders.service.spec.ts`, `customer-account.service.spec.ts` | TC-DAL-001..008 | — |
| S2 | AC05 | `administration/compliance/`, `permission.enum.ts`, `api-tags.ts`, `openapi.json`, canonical docs | `role-permissions.spec.ts` | TC-DAL-009..012 | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | src/infrastructure/data-access-log/data-access-log.port.ts, src/infrastructure/data-access-log/prisma-data-access-log.service.ts, src/infrastructure/data-access-log/data-access-log.module.ts, src/infrastructure/data-access-log/testing/in-memory-data-access-log.ts, src/modules/user-profile/data/recorded-personal-data-access-log.ts, src/modules/user-profile/data/noop-personal-data-access-log.ts (xoá), src/modules/user-profile/user-profile.module.ts, src/modules/user-profile/services/contracts/personal-data-access-log.port.ts, src/modules/checkout/services/admin-orders.service.ts, src/modules/checkout/admin/controllers/admin-orders.controller.ts, src/modules/checkout/checkout.module.ts, src/modules/user-profile/testing/customer-test-fakes.ts | Port `record({ staffUserId, action, subjectUserId?, orderId?, searchedPhone? })`; `view_customer`, `view_order`, `search_by_phone` | — | ghi lỗi → lỗi lan ra, không trả dữ liệu |
| AC02 | src/modules/checkout/models/admin-order-search.ts | `q` có chữ cái = Mã đơn, không ghi (Q4); danh sách không `q` không ghi | — | — |
| AC03 | src/infrastructure/data-access-log/phone-hmac.ts, src/config/env.validation.ts, src/config/env.validation.spec.ts, .env.example, .env.test.example, .github/workflows/ci.yml, scripts/write-openapi.ts, docs/canonical/architecture/12-configuration.md, README.md, docs/canonical/testing/strategy.md | HMAC-SHA256 hex của SĐT đã bỏ khoảng trắng và `-` (Q5); `PII_HMAC_SECRET` ≥ 32 (Q2) | — | thiếu biến → app không khởi động |
| AC04 | prisma/schema/compliance.prisma, prisma/schema/enums.prisma, prisma/schema/identity.prisma, prisma/schema/schema.prisma, prisma/migrations/<ts>_data_access_logs/migration.sql | bảng `data_access_logs`, enum `DataAccessAction`, FK users RESTRICT, FK orders (Q12); `subject_user_id` = `customerId` đơn (Q6) | — | — |
| AC05 | src/modules/administration/compliance/admin/controllers/admin-data-access-logs.controller.ts, src/modules/administration/compliance/admin/dto/data-access-log-query.dto.ts, src/modules/administration/compliance/admin/dto/data-access-log-response.dto.ts, src/modules/administration/compliance/services/data-access-log.service.ts, src/modules/administration/compliance/services/contracts/data-access-log.repository.ts, src/modules/administration/compliance/data/prisma-data-access-log.repository.ts, src/modules/administration/compliance/models/data-access-log.model.ts, src/modules/administration/administration.module.ts, src/security/contracts/permission.enum.ts, src/security/contracts/role-permissions.ts, src/security/contracts/role-permissions.spec.ts, src/common/swagger/api-tags.ts, docs/openapi/openapi.json | `GET /admin/data-access-logs`, `ADMINISTRATION_DATA_ACCESS_LOG_VIEW` chỉ Admin (Q7); lọc, phân trang, không trả HMAC (Q8) | — | rỗng → `[]` |
| AC06 | test/support/customer-account-e2e.ts, test/support/staff-account-e2e.ts, test/support/test-accounts.ts, test/support/cod-order-fixtures.ts, test/admin/administration/data-access-logs.e2e-spec.ts | dọn `dataAccessLog` trước khi xoá user/đơn (FK RESTRICT); e2e mới | — | — |

Tài liệu đi cùng AC: docs/canonical/architecture/modules/administration.md, docs/canonical/architecture/modules/user-profile.md, docs/canonical/architecture/modules/ordering.md, docs/canonical/architecture/05-auth-security.md, docs/canonical/architecture/11-database.md, docs/canonical/architecture/01-system.md (§9 cây `infrastructure/`), docs/canonical/testing/traceability.md (CMP-07 PASS lúc ship), docs/canonical/architecture/README.md, docs/canonical/business/02-actors-permissions.md (dòng ma trận, quy tắc §4), docs/supporting/plan/README.md.

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| src/infrastructure/data-access-log/* (mới) | hai module (user-profile, checkout) ghi cùng bảng | file mới | user-profile, checkout |
| src/config/env.validation.ts | biến bắt buộc mới | biến cũ không đổi | toàn app, `env.validation.spec.ts` |
| test/support/*.ts (4 file) | FK RESTRICT chặn xoá user/đơn có log | thêm `deleteMany`, không đổi hành vi | mọi e2e dùng helper |

## 2. Tests per AC

Test design: `.delivery/116-personal-data-access-logs/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | admin-orders.service.spec.ts: `view` ghi `view_order` với người xem; `list` với `q` SĐT ghi `search_by_phone`<br>data-access-logs.e2e-spec.ts: TC-DAL-001 mở chi tiết Khách hàng ghi một dòng `VIEW_CUSTOMER`<br>data-access-logs.e2e-spec.ts: TC-DAL-002 mở chi tiết đơn ghi `VIEW_ORDER`; TC-DAL-003 tìm đơn và Khách hàng theo SĐT ghi `SEARCH_BY_PHONE` | — | — | — |
| AC02 | admin-order-search.spec.ts: bảng `q` → SĐT / Mã đơn / rỗng; admin-orders.service.spec.ts: `get`, `list` không `q`, `q` Mã đơn, `customerId` không ghi<br>data-access-logs.e2e-spec.ts: TC-DAL-004 danh sách đơn, tìm Mã đơn, tìm Khách hàng theo email, khoá/mở khoá, xác nhận đơn không thêm dòng | — | — | — |
| AC03 | phone-hmac.spec.ts: cùng số khác định dạng ra cùng HMAC, khoá khác ra HMAC khác, không chứa số thô; env.validation.spec.ts: thiếu/ngắn `PII_HMAC_SECRET` bị từ chối<br>data-access-logs.e2e-spec.ts: TC-DAL-005 dòng `SEARCH_BY_PHONE` có `query_hmac`, không cột nào chứa SĐT thô | — | — | — |
| AC04 | admin-orders.service.spec.ts: `view` truyền `orderId` và `customerId` (null với đơn chưa gắn)<br>data-access-logs.e2e-spec.ts: TC-DAL-006 log đơn trỏ tới đơn và Tài khoản đặt, log Khách hàng trỏ tới Tài khoản | — | — | — |
| AC05 | role-permissions.spec.ts: chỉ Admin có `ADMINISTRATION_DATA_ACCESS_LOG_VIEW`<br>data-access-logs.e2e-spec.ts: TC-DAL-009 Admin đọc mới nhất trước, lọc `staffUserId`/`action`/`subjectUserId`/`orderId`/`from`/`to`; TC-DAL-010 Quản lý shop `403`; TC-DAL-011 response không có `queryHmac`, `ipHmac`; TC-DAL-012 đọc log không thêm dòng | — | — | — |
| AC06 | admin-orders.service.spec.ts, customer-account.service.spec.ts: lệnh ghi lỗi làm request lỗi, không trả chi tiết<br>data-access-logs.e2e-spec.ts: TC-DAL-007 dòng log có ngay khi response trả về; TC-DAL-008 hai lượt xem ghi hai dòng | — | — | — |

## 3. Test data (capability `real-api`)

—

## 4. Shared-environment writes (approved at G1)

—

## 5. External requests

—

## 6. Test → evidence map

`.delivery/116-personal-data-access-logs/evidence-map.json`: TC-DAL-001..008 → AC01–AC04, AC06; TC-DAL-009..012 → AC05.
