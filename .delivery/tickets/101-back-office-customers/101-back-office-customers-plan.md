# 101-back-office-customers: Plan

Spec: [101-back-office-customers-spec.md](101-back-office-customers-spec.md). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02, AC03 | Quyền, controller (GET), `customer-account.service.ts`, repo, `AuthService.lastDisablementOf` | `role-permissions.spec.ts`, `customer-account-rules.spec.ts`, `customer-account.service.spec.ts`, `account-lifecycle.service.spec.ts` | TC-CUST-001..006 | — |
| S2 | AC04, AC05, AC06, AC07, AC08 | controller (POST), `disable-customer.dto.ts`, service, `api-tags.ts`, `openapi.json`, docs | `customer-account-rules.spec.ts`, `customer-account.service.spec.ts` | TC-CUST-007..022 | S1 |

## 1. Changes per AC

`UP/` = `src/modules/user-profile/`, `AUTH/` = `src/modules/auth/`.

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |
| AC01 | `src/security/contracts/permission.enum.ts`, `src/security/contracts/role-permissions.ts`, `docs/canonical/business/02-actors-permissions.md` | Thêm `ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW`/`_MANAGE`; thêm vào `STAFF_PERMISSIONS`; ghi tên vào ma trận §3.2 | — | Khách hàng `403` |
| AC02 | new `UP/admin/controllers/admin-customers.controller.ts`, `UP/admin/dto/list-customers-query.dto.ts`, `UP/admin/dto/customer-summary-response.dto.ts`, `UP/admin/dto/paginated-customer-response.dto.ts`, `UP/admin/mappers/customer-response.mapper.ts`, `UP/services/customer-account.service.ts`, `UP/services/contracts/customer-account.repository.ts`, `UP/data/prisma-customer-account.repository.ts`, `UP/models/customer-account.model.ts`, `UP/models/customer-account-rules.ts`, `UP/services/contracts/personal-data-access-log.port.ts`, `UP/data/noop-personal-data-access-log.ts`; changed `UP/user-profile.module.ts` | `q` (trim, ≤ 100) + `status`. Rule `classifySearch(q)` → `phone` (chỉ số, `+`, khoảng trắng, `-`) / `email` (Q1). Repo: `role=CUSTOMER`, email `contains` ci / phone `contains` sau khi bỏ khoảng trắng, `-`; `NEWEST_FIRST`. Nhánh phone gọi `PersonalDataAccessLog.phoneSearched` (no-op, Q3) | — | Trang rỗng: `items: []` |
| AC03 | `admin-customers.controller.ts`, new `UP/admin/dto/customer-detail-response.dto.ts`, `customer-account.service.ts`, mapper; `AUTH/services/auth.service.ts`, `AUTH/services/account/account-lifecycle.service.ts`, `AUTH/services/contracts/account-disablement.repository.ts`, `AUTH/data/prisma/prisma-account-disablement.repository.ts`, `AUTH/models/account-disablement.model.ts`, `AUTH/testing/auth-test-fakes.ts`, new `AUTH/testing/in-memory-disablements.ts`, new `UP/testing/customer-test-fakes.ts` | 6 trường + `signInMethodsOf` + `lastDisablementOf(id)` → `{ reason, disabledAt, disabledBy } \| null` (Q2, Q7). Không phải `CUSTOMER` → `NotFoundError`. Gọi `PersonalDataAccessLog.detailViewed` | — | `404 Customer not found` |
| AC04 | `admin-customers.controller.ts`, new `UP/admin/dto/disable-customer.dto.ts`, `customer-account.service.ts`, `customer-account-rules.ts`, repo (`findCustomer(id, { lockForUpdate })`) | `reason` bắt buộc, trim, ≤ 500 (Q5). `run(lock → assertCanDisable → auth.disableAccount → audit 'customer.disable')`; 200 + chi tiết (Q4). Không gửi thư | — | `400`, `404`, `409` |
| AC05 | `admin-customers.controller.ts`, `customer-account.service.ts`, `customer-account-rules.ts` | `run(lock → assertCanEnable → auth.enableAccount → audit 'customer.enable')`; 200 + chi tiết | — | `404`, `409` |
| AC06 | `customer-account-rules.ts` | `assertCanDisable`: chỉ `PENDING`/`ACTIVE`; `assertCanEnable`: chỉ `DISABLED`; khác → `ConflictError` (Q6) | `Customer account is already disabled`, `Customer account is not disabled` | `409` |
| AC07 | new `test/admin/user-profile/admin-customers.e2e-spec.ts`, `test/system/customer-account-race.e2e-spec.ts`, `test/support/customer-account-e2e.ts` | Theo mục 2; race ở `test/system/` | — | — |
| AC08 | `src/common/swagger/api-tags.ts`, `docs/openapi/openapi.json`, `docs/canonical/architecture/modules/user-profile.md`, `docs/supporting/plan/tasks/todo/101-back-office-customers.md` | Tag `ADMIN_CUSTOMERS`; `@ApiErrorResponses` đủ mã; `npm run openapi:write`; bỏ dòng "Chưa có /admin/customers"; ticket → done ở ship | — | — |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |
| `AUTH/services/auth.service.ts` (+ lifecycle, repo Lần khoá, fakes) | Lần khoá thuộc `auth`; đọc qua `AuthService` (ticket, luật 5) | Chỉ thêm hàm đọc | `user-profile` (staff), `auth` |
| `src/security/contracts/permission.enum.ts`, `role-permissions.ts` | Quyền mới (AC01) | Quyền cũ giữ nguyên | mọi controller `@Authorize`; test `role-permissions.spec.ts`, `roles.e2e-spec.ts` |

## 2. Tests per AC

E2E: Vitest + supertest trên `be_demo_test`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `role-permissions.spec.ts`: TC-CUST-101 STAFF và ADMIN có cả hai Quyền, CUSTOMER không. `admin-customers.e2e-spec.ts`: TC-CUST-001 Quản lý shop và Admin gọi được 4 route; TC-CUST-002 Khách hàng `403` ở cả 4 route | — | — | — |
| AC02 | `customer-account-rules.spec.ts`: TC-CUST-102 `classifySearch` (số/`+`/khoảng trắng → phone; có `@` hoặc chữ → email; rỗng → không lọc). `customer-account.service.spec.ts`: TC-CUST-103 nhánh phone gọi `phoneSearched`, nhánh email không. `admin-customers.e2e-spec.ts`: TC-CUST-003 email ci một phần, SĐT, `status`, phân trang, chỉ `CUSTOMER`, 6 trường | — | — | — |
| AC03 | `account-lifecycle.service.spec.ts`: TC-CUST-104 `lastDisablementOf` trả lần mới nhất, `null` khi chưa khoá. `customer-account.service.spec.ts`: TC-CUST-105 gọi `detailViewed`. `admin-customers.e2e-spec.ts`: TC-CUST-004 chi tiết có `hasPassword`, `googleLinked`, `lastDisablement` sau khoá rồi mở; TC-CUST-005 id Staff/không tồn tại `404`; TC-CUST-006 không có trường đơn/địa chỉ | — | — | — |
| AC04 | `customer-account.service.spec.ts`: TC-CUST-106 khoá ghi Lần khoá + audit customer.disable có `reason`. `admin-customers.e2e-spec.ts`: TC-CUST-007 khoá `ACTIVE` và `PENDING` → `DISABLED`, mail sink rỗng; TC-CUST-008 `reason` thiếu/chỉ khoảng trắng/> 500 → `400`. `customer-account-race.e2e-spec.ts`: TC-CUST-021 hai khoá cùng lúc → một `200`, một `409`, một Lần khoá | — | — | — |
| AC05 | `customer-account.service.spec.ts`: TC-CUST-107 mở khoá ghi audit customer.enable. `admin-customers.e2e-spec.ts`: TC-CUST-009 có mật khẩu → `ACTIVE`; TC-CUST-010 chỉ Google → `ACTIVE`; TC-CUST-011 không cả hai → `PENDING`. `customer-account-race.e2e-spec.ts`: TC-CUST-022 hai mở khoá cùng lúc → `200` + `409` | — | — | — |
| AC06 | `customer-account-rules.spec.ts`: TC-CUST-108 bảng chuyển trạng thái. `admin-customers.e2e-spec.ts`: TC-CUST-012 khoá `DISABLED` → `409`; mở khoá `ACTIVE`/`PENDING` → `409` | — | — | — |
| AC07 | `admin-customers.e2e-spec.ts`: TC-CUST-013 access token cũ `401`, refresh `401`; TC-CUST-014 đăng nhập mật khẩu và Google nhận lỗi chung; TC-CUST-015 quên mật khẩu không gửi thư; TC-CUST-016 audit lỗi → rollback, vẫn `ACTIVE`, không Lần khoá. `customer-account-race.e2e-spec.ts`: TC-CUST-017 khoá ∥ kích hoạt bằng link; TC-CUST-018 khoá ∥ Google; TC-CUST-019 khoá ∥ refresh: không còn phiên hợp lệ | — | — | — |
| AC08 | `admin-customers.e2e-spec.ts`: TC-CUST-020 4 operation có trong document Swagger. `openapi:write` không breaking | — | — | — |

## 3. Test data (capability `real-api`)

—

## 4. Shared-environment writes (approved at G1)

— (e2e chỉ ghi `be_demo_test`)

## 5. External requests

—

## 6. Test → evidence map

`.delivery/101-back-office-customers/evidence-map.json`: TC-CUST-001…022 → AC01…AC08.
