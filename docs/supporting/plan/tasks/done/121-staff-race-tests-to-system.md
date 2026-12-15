---
status: done
pr: '#289'
blocked-by: []
---

# Move the staff account race tests to `test/system`

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** [testing/strategy.md](../../../../canonical/testing/strategy.md) đặt test đồng thời ở `test/system/*-race.e2e-spec.ts`. `test/admin/user-profile/admin-staff.e2e-spec.ts` vẫn giữ nhóm `concurrency` (khoá Staff ∥ nhận Lời mời, ∥ refresh, ∥ quên mật khẩu) trong API test. Ticket 101 chép theo mẫu này và review phải chuyển lại sang `test/system/customer-account-race.e2e-spec.ts`. Nguồn: retro 3 (2026-12-15).

**Phạm vi.**

- [x] Chuyển nhóm `concurrency` của `admin-staff.e2e-spec.ts` sang `test/system/staff-account-race.e2e-spec.ts`; giữ nguyên assertion và tên test.
- [x] Helper dùng chung giữa hai file đặt ở `test/support/` (xem `test/support/customer-account-e2e.ts` của Ticket 101); helper chỉ một file dùng thì để lại trong file đó.
- [x] Test rollback audit (một request) ở lại API test.

**Ngoài phạm vi.** Đổi hành vi khoá/mở khoá Staff; viết race mới.

**Tiêu chí hoàn tất.**

- [x] `admin-staff.e2e-spec.ts` không còn request song song; số test của hai file cộng lại không đổi.
- [x] `npm run lint`, `typecheck`, `test:e2e` đạt.

## Kết quả

PR #289. 6 test gửi request song song (4 `concurrency`, 2 `races with forgot-password`) sang `test/system/staff-account-race.e2e-spec.ts`, tên và assertion giống hệt bản cũ. `admin-staff.e2e-spec.ts` còn 22 test, không còn `Promise.all`; tổng 28 không đổi. Helper chung ở `test/support/staff-account-e2e.ts`; `auditRows`, `getStaff` ở lại API test. Nhóm `audit rollback` ở lại API test.

- Kiểm tra ngày 2026-12-15: `npm run lint`, `typecheck` đạt; `npm run test:e2e` 411 đạt, 6 skip trên `be_demo_test`.
- Ghi chép giao Ticket: `.delivery/121-staff-race-tests-to-system/`, `.delivery/tickets/121-staff-race-tests-to-system/`.
- Còn lại ngoài phạm vi: danh sách race test trong `testing/strategy.md` mục "Test đồng thời" đã lỗi thời; race test cũ không có barrier trước `Promise.all`.
