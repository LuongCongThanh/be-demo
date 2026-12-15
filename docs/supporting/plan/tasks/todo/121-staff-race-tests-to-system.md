---
status: todo
pr:
blocked-by: []
---

# Move the staff account race tests to `test/system`

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** [testing/strategy.md](../../../../canonical/testing/strategy.md) đặt test đồng thời ở `test/system/*-race.e2e-spec.ts`. `test/admin/user-profile/admin-staff.e2e-spec.ts` vẫn giữ nhóm `concurrency` (khoá Staff ∥ nhận Lời mời, ∥ refresh, ∥ quên mật khẩu) trong API test. Ticket 101 chép theo mẫu này và review phải chuyển lại sang `test/system/customer-account-race.e2e-spec.ts`. Nguồn: retro 3 (2026-12-15).

**Phạm vi.**

- [ ] Chuyển nhóm `concurrency` của `admin-staff.e2e-spec.ts` sang `test/system/staff-account-race.e2e-spec.ts`; giữ nguyên assertion và tên test.
- [ ] Helper dùng chung giữa hai file đặt ở `test/support/` (xem `test/support/customer-account-e2e.ts` của Ticket 101); helper chỉ một file dùng thì để lại trong file đó.
- [ ] Test rollback audit (một request) ở lại API test.

**Ngoài phạm vi.** Đổi hành vi khoá/mở khoá Staff; viết race mới.

**Tiêu chí hoàn tất.**

- [ ] `admin-staff.e2e-spec.ts` không còn request song song; số test của hai file cộng lại không đổi.
- [ ] `npm run lint`, `typecheck`, `test:e2e` đạt.
