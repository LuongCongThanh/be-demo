# 121-staff-race-tests-to-system: Chuyển race test của Staff sang test/system — Spec

| | |
| --- | --- |
| Ticket | [121-staff-race-tests-to-system](../../../docs/supporting/plan/tasks/todo/121-staff-race-tests-to-system.md) |
| Linked docs | [testing/strategy.md](../../../docs/canonical/testing/strategy.md) (dòng "Đồng thời": `test/system/*-race.e2e-spec.ts`) |
| API contract | — (không đổi) |
| External status | — |

## 1. What the ticket does

Dời các test gửi request song song (khoá/đổi email Staff ∥ nhận Lời mời, ∥ làm mới phiên, ∥ quên mật khẩu) khỏi API test `test/admin/user-profile/admin-staff.e2e-spec.ts` sang `test/system/staff-account-race.e2e-spec.ts`, theo mẫu của Ticket 101. Chỉ dời test, không đổi hành vi, API hay assertion. Chưa có lần giao trước.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Nhóm `concurrency` (gồm race với quên mật khẩu) sang `test/system/staff-account-race.e2e-spec.ts`; giữ assertion và tên test; `admin-staff.e2e-spec.ts` không còn request song song; tổng số test không đổi | local | — | Dời 4 test `concurrency` + 2 test `races with forgot-password` | `test/admin/user-profile/`, `test/system/` | — |
| AC02 | Helper dùng chung giữa hai file đặt ở `test/support/`; helper chỉ một file dùng thì để lại file đó | local | — | Thêm `test/support/staff-account-e2e.ts` theo mẫu `customer-account-e2e.ts` | `test/support/` | — |
| AC03 | Test rollback audit ở lại API test; `npm run lint`, `typecheck`, `test:e2e` đạt | local | — | Giữ nhóm `audit rollback`; chạy các lệnh trên `be_demo_test` | toàn repo | — |

To code: AC01–AC03. External: —.

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| — | không đổi | — | — |

New errors to handle: —.

## 4. Screens / modules

- `admin-staff.e2e-spec.ts` hôm nay có 28 test; 6 test dùng `Promise.all`: 4 trong `concurrency`, 2 trong `races with forgot-password`.
- Helper race test cần: `server`, `asAdmin`, `uniqueEmail`, `refreshCookieOf`, `userWithToken`, `invite`, `setPassword`, `invitedStaff`, `activeStaff`, `cleanup`. Chỉ API test dùng: `getStaff`, `auditRows`, `login` với mật khẩu khác, `withAuditFailure`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Nhóm `races with forgot-password` có dời không (Ticket chỉ nêu `concurrency`) | dời / để | Dời: Ticket ghi "∥ quên mật khẩu" và tiêu chí "không còn request song song" | Dời cả 2 test | default: Ticket mục Vấn đề + Tiêu chí hoàn tất | no |
| Q2 | — | Nhánh | nhánh mới từ dev / nhánh hiện tại | Nhánh mới `chore/121-staff-race-tests-to-system` | Nhánh mới từ dev | user, 2026-12-15 | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: lite. One slice `S1`.

| AC | Files (new / changed) | Change | Unit / component tests | E2E | Visual | Real API |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | `test/system/staff-account-race.e2e-spec.ts` (mới), `test/admin/user-profile/admin-staff.e2e-spec.ts` | Dời 6 test nguyên tên và assertion; bỏ 2 `describe` cũ | `test/system/staff-account-race.e2e-spec.ts`: TC-STAFFRACE-001 6 test race đạt ở file mới, cùng tên và assertion; `test/admin/user-profile/admin-staff.e2e-spec.ts`: TC-STAFFRACE-002 không còn Promise.all, hai file cộng lại 28 test (22 + 6) | — | — | — |
| AC02 | `test/support/staff-account-e2e.ts` (mới) | Hàm `staffAccountE2e(context, emailDomain)` trả helper dùng chung; hai spec dùng nó | `test/admin/user-profile/admin-staff.e2e-spec.ts`: TC-STAFFRACE-003 API test còn lại đạt khi dựng helper từ staff-account-e2e (test/support) | — | — | — |
| AC03 | `test/admin/user-profile/admin-staff.e2e-spec.ts` | Giữ nhóm `audit rollback` | `test/admin/user-profile/admin-staff.e2e-spec.ts`: TC-STAFFRACE-004 3 test rollback audit vẫn ở API test và đạt; lint, typecheck, test:e2e đạt | — | — | — |

Test design: `.delivery/121-staff-race-tests-to-system/test-design.json`. Strings / locale keys: —. Loading / error / empty: —. Shared-environment writes: none (e2e chạy trên `be_demo_test` local).

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
