# 121-staff-race-tests-to-system: Report — results, evidence, review

| | |
| --- | --- |
| Ticket | [121-staff-race-tests-to-system](../../../docs/supporting/plan/tasks/done/121-staff-race-tests-to-system.md) — Chuyển race test của Staff sang test/system |
| Code | `chore/121-staff-race-tests-to-system` — commits: `git log --oneline --grep "121"` |
| Date | 2026-12-15 |
| Mode | lite |
| Results | unit — · e2e 28/28 (2 file của ticket), 411/411 + 6 skip (toàn suite) · real API — |

## 1. Summary

AC01–AC03 đạt. 6 test gửi request song song (4 `concurrency`, 2 `races with forgot-password`) đã sang `test/system/staff-account-race.e2e-spec.ts`, nội dung giống hệt bản trên `dev` (diff bỏ dòng trống rỗng). `admin-staff.e2e-spec.ts` còn 22 test, không còn `Promise.all`; tổng 28 như trước. Helper chung ở `test/support/staff-account-e2e.ts`. Không đổi code `src/`.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Dời test song song, giữ tên và assertion, tổng không đổi | `test/system/staff-account-race.e2e-spec.ts` (6), TC-STAFFRACE-001/002 | `be_demo_test` | ✅ | `evidence/121-staff-race-tests-to-system/AC01/` |
| AC02 | Helper dùng chung ở `test/support/` | `test/admin/user-profile/admin-staff.e2e-spec.ts`, TC-STAFFRACE-003 | `be_demo_test` | ✅ | `evidence/121-staff-race-tests-to-system/AC02/` |
| AC03 | Rollback audit ở lại API test; lint, typecheck, test:e2e đạt | 3 test `audit rollback`, TC-STAFFRACE-004 | `be_demo_test` | ✅ | `evidence/121-staff-race-tests-to-system/AC03/`, `.delivery/121-staff-race-tests-to-system/logs/full-e2e.log` |

Evidence index: `evidence/121-staff-race-tests-to-system/INDEX.md`. Look first: `test/system/staff-account-race.e2e-spec.ts`.

## 3. External requests

Không có.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | nit | `test/support/staff-account-e2e.ts:11` | `STAFF_PASSWORD` export nhưng không ai import | smell: Speculative Generality | fixed (bỏ `export`) |
| S2 | nit | `test/system/staff-account-race.e2e-spec.ts:62-105` | Cụm `me 401` + `refresh 401` lặp 4 lần | smell: Duplicated Code | reported: AC01 giữ nguyên assertion |
| S3 | nit | `test/support/staff-account-e2e.ts:30, 69-77` | `refreshCookieOf`, `cleanup` giống `customer-account-e2e.ts` | smell: Duplicated Code | reported: gộp khi có file support thứ ba |
| S4 | thông tin | `docs/canonical/testing/strategy.md` mục Test đồng thời | Danh sách race test lỗi thời; race cũ không có barrier trước `Promise.all` | strategy.md | reported: có từ trước, ngoài phạm vi |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | out of scope | `test/admin/user-profile/admin-staff.e2e-spec.ts:15` | Doc-comment cũ (US-1001, US-1201, Ticket 97) bị thay bằng con trỏ sang file race | AC01 "giữ assertion và tên test" | fixed: giữ cả hai ý |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | 6 test trong `staff-account-race.e2e-spec.ts` (trạng thái DB, 401/400) | đủ | Tên `it` trùng HEAD; 22 + 6 = 28; không còn `Promise.all` (đếm, không phải test) |
| AC02 | 28 test của hai file dựng helper qua `staffAccountE2e` | đủ | Gián tiếp; `auditRows`, `getStaff` ở lại API test |
| AC03 | 3 test `audit rollback` trong API test | đủ | Lint, typecheck, `test:e2e` (411 đạt) trong gate `review-r1` và `logs/full-e2e.log` |

### 4.4 Scope

`check-scope.mjs`: SCOPE OK (planned 4, requested 0, shared 0). Không đổi `src/`.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| — | Không có | — | — |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | `npm run test:e2e` ở máy cần `FRONTEND_URL`, `CMS_URL` trong shell vì `.env` local để rỗng (có từ trước, không do ticket) | thấp | dev |

## 6. Data left on shared environments

Không có.

## 7. Re-run

```bash
set -a && . ./.env.test && set +a
FRONTEND_URL=http://localhost:3000 CMS_URL=http://localhost:3001 npx vitest run --config ./vitest.config.e2e.ts test/admin/user-profile/admin-staff.e2e-spec.ts test/system/staff-account-race.e2e-spec.ts
FRONTEND_URL=http://localhost:3000 CMS_URL=http://localhost:3001 npm run test:e2e
```
