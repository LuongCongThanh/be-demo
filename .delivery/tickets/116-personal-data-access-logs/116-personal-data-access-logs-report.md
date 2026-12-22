# 116-personal-data-access-logs: Report — results, evidence, review

|  |  |
| --- | --- |
| Ticket | [116-personal-data-access-logs](../../../docs/supporting/plan/tasks/todo/116-personal-data-access-logs.md) — Ghi lịch sử truy cập dữ liệu cá nhân |
| Code | `feature/116-personal-data-access-logs` — commits: `git log --oneline --grep "(116)"` |
| Date | 2026-12-22 |
| Mode | full (slices S1–S2) |
| Results | unit 999/999 · e2e 628/630 (2 skipped sẵn có) · real API — |

## 1. Summary

AC01–AC06 đạt, không AC nào bị chặn. Bảng `data_access_logs` (migration `20261222150000_data_access_logs`, enum `DataAccessAction`) ghi qua Port dùng chung `DataAccessLog` ở `src/infrastructure/data-access-log/`, theo mẫu `AuditLog`, nên `user-profile` và `checkout` không phụ thuộc `administration`. Điểm ghi: chi tiết Khách hàng (`VIEW_CUSTOMER`), chi tiết Đơn (`VIEW_ORDER`, có chủ đơn hoặc `null`), `q` là SĐT ở danh sách Khách hàng và danh sách Đơn (`SEARCH_BY_PHONE`, chỉ lưu HMAC-SHA256 với khoá mới `PII_HMAC_SECRET`). Ghi đồng bộ trước khi trả, ghi lỗi thì request lỗi, cho mọi người dùng back-office, kể cả Admin. Admin đọc bằng `GET /admin/data-access-logs` (Quyền mới `ADMINISTRATION_DATA_ACCESS_LOG_VIEW`, chỉ Admin), phân trang, mới nhất trước, không trả HMAC. OpenAPI chỉ thêm một operation, một tag, một giá trị enum Quyền; không có Breaking Change. `PII_HMAC_SECRET` là biến bắt buộc mới: mọi môi trường phải đặt nó trước khi chạy bản này.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Mở chi tiết Khách hàng, chi tiết Đơn, tìm theo SĐT ghi một dòng | `data-access-logs.e2e-spec.ts` TC-DAL-001..003; `admin-orders.service.spec.ts`; `customer-account.service.spec.ts` | be_demo_test | ✅ | `evidence/<KEY>/e2e/AC01/` |
| AC02 | Danh sách, tìm theo Mã đơn/email, khoá/mở khoá, chuyển trạng thái không ghi | TC-DAL-004; `admin-order-search.spec.ts` (10 case); `admin-orders.service.spec.ts` | be_demo_test | ✅ | `…/e2e/AC02/` |
| AC03 | Chỉ lưu HMAC của SĐT; khoá bắt buộc ≥ 32 ký tự | TC-DAL-005; `phone-hmac.spec.ts`; `env.validation.spec.ts` | be_demo_test | ✅ | `…/e2e/AC03/` |
| AC04 | Dòng đơn trỏ tới đơn và chủ đơn; đơn lịch sử thì `null` | TC-DAL-006; `admin-orders.service.spec.ts` | be_demo_test | ✅ | `…/e2e/AC04/` |
| AC05 | Admin đọc, lọc, mới nhất trước; Quản lý shop 403; không trả HMAC; đọc không ghi | TC-DAL-009..012; `role-permissions.spec.ts` | be_demo_test | ✅ | `…/e2e/AC05/` |
| AC06 | Dòng có ngay khi response trả; ghi lỗi thì request lỗi; mỗi lượt một dòng | TC-DAL-007, 008; `admin-orders.service.spec.ts`; `customer-account.service.spec.ts` | be_demo_test | ✅ | `…/e2e/AC06/` |

Evidence index: `evidence/<KEY>/INDEX.md` (31 dòng, 0 FAIL). Look first: `e2e/AC03/` (cột nào chứa SĐT thô) và `e2e/AC05/` (route đọc chỉ Admin, không trả HMAC).

### Verification

Gate: `.delivery/<KEY>/logs/gate/verify/summary.md`, `verification.json`; `check-verification` → `VERIFICATION OK`. `npm test` 109 file (999 test); `npm run test:e2e` 66 file đạt, 1 file skip sẵn có (628/630), chạy toàn bộ vì helper dùng chung ở `test/support/` đổi. `script:e2e-contract-report` chạy vì controller và DTO đổi; `script:tooling-tests` chạy vì `scripts/write-openapi.ts` đổi. Ngoại lệ đã chấp nhận: `script:format` lần đầu đỏ vì file local `.claude/settings.local.json` (bị gitignore, ngoài ticket); theo đồng ý của người dùng đã chạy prettier cho file đó, không commit.

Assertion chính:

- AC01: `test/admin/administration/data-access-logs.e2e-spec.ts:58`, `:66`, `:77` (một dòng đúng `action`, `staffUserId`, `subjectUserId`/`orderId`); `src/modules/checkout/services/admin-orders.service.spec.ts:136`, `:167`.
- AC02: `data-access-logs.e2e-spec.ts:87` (không thêm dòng nào sau danh sách, tìm theo Mã đơn và email, khoá, mở khoá, xác nhận đơn); `src/modules/checkout/models/admin-order-search.spec.ts`; `admin-orders.service.spec.ts:154`.
- AC03: `data-access-logs.e2e-spec.ts:103` (không cột nào chứa số thô, `query_hmac` bằng HMAC của số đã chuẩn hoá); `src/infrastructure/data-access-log/phone-hmac.spec.ts:7`, `:12`, `:17`; `src/config/env.validation.spec.ts:82`.
- AC04: `data-access-logs.e2e-spec.ts:121`; `admin-orders.service.spec.ts:145`.
- AC05: `data-access-logs.e2e-spec.ts:158` (thứ tự, `meta`, từng bộ lọc, `400` với `action` sai), `:190` (403, 403, 401), `:198` (đúng sáu khoá, không có HMAC), `:208`.
- AC06: `data-access-logs.e2e-spec.ts:137`, `:147`; `admin-orders.service.spec.ts:175`; `src/modules/user-profile/services/customer-account.service.spec.ts:39`.

## 3. External requests

Không có.

## 4. Code review

Mode `main`: hai lượt riêng trong phiên chính (Standards rồi Spec), cùng ngữ cảnh vì phiên không spawn worker. Base `HEAD` (7cf1a628). Báo cáo: `logs/review-standards.md`, `logs/review-spec.md`. Không finding nào đổi code, nên không có vòng sửa.

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | nit | `src/modules/checkout/models/admin-order-search.ts:9` | Đòi ít nhất một chữ số; `classifySearch` của `user-profile` (`customer-account-rules.ts:17`) coi `q = "+"` là tìm theo SĐT, nên chỉ danh sách Khách hàng ghi thêm một dòng | Spec Q4 | reported |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| — | — | — | Không có | — | — |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | e2e `:58`, `:66`, `:77`; `admin-orders.service.spec.ts:136`, `:167` | Có | Đọc bảng sau response |
| AC02 | e2e `:87`; `admin-order-search.spec.ts`; `admin-orders.service.spec.ts:154` | Có | Đếm dòng trước/sau |
| AC03 | e2e `:103`; `phone-hmac.spec.ts:7`, `:12`, `:17`; `env.validation.spec.ts:82` | Có | Quét mọi cột |
| AC04 | e2e `:121`; `admin-orders.service.spec.ts:145` | Có | Đơn lịch sử `null` |
| AC05 | e2e `:158`, `:190`, `:198`, `:208`; `role-permissions.spec.ts` | Có | Sáu khoá, không HMAC |
| AC06 | e2e `:137`, `:147`; `admin-orders.service.spec.ts:175`; `customer-account.service.spec.ts:39` | Có | Ghi lỗi thì request lỗi |

### 4.4 Scope

`check-scope`: SCOPE OK (planned 57 · requested 0 · plumbing 42 · shared 0). File dùng chung đã đổi: helper `test/support/*` (thêm bước xoá `data_access_logs` trước khi xoá user/đơn), `env.validation.ts` (biến bắt buộc mới), `permission.enum.ts`, `api-tags.ts`; toàn bộ e2e (628/630) và unit (999/999) xanh. Không có file ngoài kế hoạch.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | `PII_HMAC_SECRET` bắt buộc: môi trường nào chưa đặt thì app không khởi động. Đổi khoá thì các HMAC cũ không còn so được với số mới tìm | Medium | Người deploy |
| 2 | `ip_hmac` luôn `null` (Q10); thêm IP cần ticket riêng | Low | BA |

## 6. Data left on shared environments

| Record | Date | Action | Final state |
| --- | --- | --- | --- |
| — | — | Không đụng môi trường chung; e2e dọn dữ liệu của mình trên `be_demo_test` | — |

## 7. Re-run

```bash
npx prisma migrate deploy --config prisma7.config.ts   # với DATABASE_URL của be_demo_test
npx vitest run src/infrastructure/data-access-log src/config/env.validation.spec.ts src/modules/checkout/models/admin-order-search.spec.ts src/modules/checkout/services/admin-orders.service.spec.ts src/modules/user-profile/services/customer-account.service.spec.ts src/security/contracts/role-permissions.spec.ts
npx vitest run --config ./vitest.config.e2e.ts test/admin/administration/data-access-logs.e2e-spec.ts
"$USERPROFILE/.agents/skills/delivering-tickets/bin/dt.exe" slice-gate --key 116-personal-data-access-logs --label verify --trace --specs test/admin/administration/data-access-logs.e2e-spec.ts
```
