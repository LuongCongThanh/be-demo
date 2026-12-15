# 101-back-office-customers: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [101-back-office-customers](../../../docs/supporting/plan/tasks/todo/101-back-office-customers.md) — Quản lý Khách hàng ở back-office |
| Code | `feature/101-back-office-customers` — commits: `git log --oneline --grep "101"` |
| Date | 2026-12-15 |
| Mode | full (slices S1, S2) |
| Results | unit 60/60 (spec của ticket) · e2e 26/26 (`admin-customers`, `customer-account-race`) · toàn bộ `npm test` 852/852, `npm run test:e2e` 411 đạt / 6 skip (SMTP thật, opt-in) · real API — (capability tắt) |

## 1. Summary

AC01–AC08 đạt. Quản lý shop và Admin có 2 Quyền mới. 4 route `/admin/customers` gồm danh sách (tìm email/SĐT theo Q1), chi tiết (cách đăng nhập, lần khoá gần nhất `{ id, email }`), khoá và mở khoá. Khoá và mở khoá chạy trong một transaction: khoá dòng, kiểm trạng thái (`409`), gọi `AuthService`, ghi audit. Điểm gọi lịch sử truy cập là port `PersonalDataAccessLog` với adapter no-op, chờ Ticket 116. OpenAPI thêm 4 route, không breaking.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Hai Quyền mới cho STAFF và ADMIN | `role-permissions.spec.ts` TC-CUST-101; `admin-customers.e2e-spec.ts` TC-CUST-001, 002 | `be_demo_test` | ✅ | `evidence/101-back-office-customers/e2e/AC01/` |
| AC02 | Danh sách, tìm, lọc, phân trang | `customer-account-rules.spec.ts` TC-CUST-102; `customer-account.service.spec.ts` TC-CUST-103; TC-CUST-003 (gồm `q='%'` khớp nguyên văn) | `be_demo_test` | ✅ | `evidence/101-back-office-customers/e2e/AC02/` |
| AC03 | Chi tiết, lần khoá gần nhất, `404` | `account-lifecycle.service.spec.ts` TC-CUST-104; TC-CUST-105; TC-CUST-004..006 | `be_demo_test` | ✅ | `evidence/101-back-office-customers/e2e/AC03/` |
| AC04 | Khoá có `reason`, audit, không thư | TC-CUST-106; TC-CUST-007, 008; race TC-CUST-021 | mail sink | ✅ | `evidence/101-back-office-customers/e2e/AC04/` |
| AC05 | Mở khoá hai nhánh, audit | TC-CUST-107; TC-CUST-009..011; race TC-CUST-022 | `be_demo_test` | ✅ | `evidence/101-back-office-customers/e2e/AC05/` |
| AC06 | Sai trạng thái nguồn `409` | TC-CUST-108; TC-CUST-012 | — | ✅ | `evidence/101-back-office-customers/e2e/AC06/` |
| AC07 | E2E phiên, lỗi chung, rollback, đồng thời | TC-CUST-013..016; `customer-account-race.e2e-spec.ts` TC-CUST-017..019 | Google verifier giả, mail sink | ✅ | `evidence/101-back-office-customers/e2e/AC07/` |
| AC08 | OpenAPI 4 route | TC-CUST-020; `npm run swagger:check` | — | ✅ | `evidence/101-back-office-customers/e2e/AC08/` |

Evidence index: `evidence/101-back-office-customers/INDEX.md`. Unit test cũng được ghi với kind `e2e` vì script gom chỉ nhận định dạng JSON của Playwright; kết quả Vitest đã được chuyển sang định dạng đó. Look first: `e2e/AC07/` (đồng thời, rollback), `e2e/AC03/tc-cust-004/`.

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | hard | `admin-customers.e2e-spec.ts` (nhóm concurrency) | Test đồng thời nằm trong API test | `testing/strategy.md:23` "`test/system/*-race.e2e-spec.ts`" | fixed: chuyển sang `test/system/customer-account-race.e2e-spec.ts`, helper chung ở `test/support/customer-account-e2e.ts` |
| S2 | judgement | `prisma-customer-account.repository.ts` | Đọc cả dòng `users` (có `passwordHash`) rồi chép bớt | `prisma-conventions.md:87` "select khi trả response" | fixed: `CUSTOMER_SELECT`, bỏ `toModel` |
| S3 | smell | `customer-test-fakes.ts`, `in-memory-disablements.ts`, mapper | Fake lặp với `staff-test-fakes.ts`; mảng song song, email `''` khi thiếu; dựng lại `disabledBy` | baseline | fixed |
| S4 | smell | `customer-account.model.ts`, `account-lifecycle.service.ts` | `CustomerListQuery` gần trùng `CustomerListFilter`; `lastDisablementOf` chuyển tiếp qua lifecycle | baseline | reported: giữ (DTO ↔ filter đã chuẩn hoá; `AuthService` là facade công khai) |
| S5 | — | `admin-customers.controller.ts` | `@Authorize(MANAGE)` ở method có cộng dồn với VIEW ở class? | — | no change: `getAllAndOverride` thay Quyền class |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | possibly wrong | `customer-account.service.ts` disable/enable | Trả chi tiết qua `findOneCustomer` nên ghi thêm `detailViewed` | AC03/Q3: điểm gọi chỉ ở chi tiết và tìm SĐT | fixed: `buildDetail` riêng; TC-CUST-106/107 assert không ghi (đã thấy đỏ trên code cũ) |
| P2 | missing | race khoá ∥ khoá, mở ∥ mở | Không test khoá dòng trước khi kiểm trạng thái | AC04, AC06 | fixed: TC-CUST-021, 022 (một `200`, một `409`, một Lần khoá/audit) |
| P3 | missing | TC-CUST-002 | Khách hàng `403` chỉ test ở GET | AC01 "Khách hàng `403`" | fixed: thêm disable/enable |
| P4 | missing | TC-CUST-102 | Không có case `q="+"` | Q1 | fixed |
| P5 | possibly wrong | `api-tags.ts` | Mô tả tag thiếu khoá/mở khoá | AC08 | fixed, `openapi:write` lại |
| P6 | missing | AC08 | Test chỉ kiểm Swagger runtime, không kiểm `openapi.json` đã commit | AC08 | reported: CI `openapi:write` + `git diff --exit-code` kiểm |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-CUST-101, 001, 002 | yes | 4 route |
| AC02 | TC-CUST-102, 103, 003 | yes | 103 kiểm port no-op (không có kết quả khác để quan sát) |
| AC03 | TC-CUST-104, 105, 004..006 | yes | — |
| AC04 | TC-CUST-106, 007, 008, 021 | yes | — |
| AC05 | TC-CUST-107, 009..011, 022 | yes | — |
| AC06 | TC-CUST-108, 012 | yes | — |
| AC07 | TC-CUST-013..019 | yes | — |
| AC08 | TC-CUST-020, `swagger:check` | yes | xem P6 |

### 4.4 Scope

`check-scope.mjs`: OK, không có file ngoài plan. File dùng chung đã duyệt ở G1: `AuthService` (+ lifecycle, repo Lần khoá, fakes) chỉ thêm hàm đọc; `permission.enum.ts`, `role-permissions.ts` thêm 2 Quyền. Đã chạy test của consumer: `admin-staff`, `roles` e2e và toàn bộ `npm test`. Một vòng sửa.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-15 | Xoá `.playwright-mcp/` (file cục bộ đã git ignore làm `prettier --check` đỏ) | — (ngoài repo) | `format:check` xanh |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| R1 | Gate của skill không chạy e2e (capability `e2e` tắt), nên e2e được chạy tay; log ở `.delivery/101-back-office-customers/logs/` | low | flow |
| R2 | Chưa có index trên `phone` / `lower(email)`; tìm `contains` quét bảng `users` khi dữ liệu lớn | low | backend, sau 101 |

## 6. Data left on shared environments

Không có.

## 7. Re-run

```bash
npx vitest run src/security/contracts/role-permissions.spec.ts src/modules/user-profile/models/customer-account-rules.spec.ts src/modules/user-profile/services/customer-account.service.spec.ts src/modules/auth/services/account/account-lifecycle.service.spec.ts
FRONTEND_URL=http://localhost:3000 CMS_URL=http://localhost:3001 npx vitest run --config ./vitest.config.e2e.ts test/admin/user-profile/admin-customers.e2e-spec.ts
```
