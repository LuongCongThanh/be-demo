# 104-legacy-auth-data-conversion: Chuyển dữ liệu Auth cũ, bảo toàn mật khẩu chưa rõ nguồn gốc — Spec

| | |
| --- | --- |
| Ticket | [104-legacy-auth-data-conversion](../../../docs/supporting/plan/tasks/todo/104-legacy-auth-data-conversion.md) |
| Linked docs | [ADR 0026](../../../docs/canonical/adr/0026-auth-legacy-consent-and-coordinated-release.md), [08-operations.md](../../../docs/canonical/architecture/08-operations.md) |
| API contract | — (không đổi) |
| External status | Đợt phát hành Auth phối hợp (ADR 0026): chưa tới; `dev` chưa merge vào `main` |

## 1. What the ticket does

Lần giao trước (PR #264, `1a358eec`) đã có migration `20261210090000_legacy_auth_conversion`, script kiểm kê và test; các ô đó đã đánh dấu. Lần này làm phần còn lại làm được trước phát hành (yêu cầu của chủ dự án 2026-12-15): script sao lưu riêng các dòng migration sẽ đổi, script khôi phục từ bản sao lưu đó, runbook phát hành, và thử sao lưu → chuyển đổi → khôi phục trên schema tạm. Số dòng thật và kiểm thử sau chuyển đổi trên môi trường thật chờ đợt phát hành.

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | Trước triển khai có sao lưu và phương án khôi phục đã thử trên môi trường kiểm soát; không mô tả xoá mật khẩu là thao tác đảo ngược được bằng SQL | local | — | `scripts/legacy-auth-backup.sql`, `scripts/legacy-auth-restore.sql`, test trên schema tạm, runbook | `scripts/`, `test/system/auth/`, `docs/supporting/guides/` | — |
| AC02 | Kiểm thử sau chuyển đổi trên môi trường thật; ghi số dòng thực tế và kết quả vào `## Kết quả` khi triển khai | external | Đợt phát hành Auth phối hợp chạy migration trên DB thật | Runbook nêu bước chạy kiểm kê trước/sau, kiểm thử sau chuyển đổi và chỗ ghi kết quả | runbook | — |
| AC03 | Khi triển khai: số lượng trước/sau thực tế, phương án sao lưu/khôi phục, hạn chế `hasPassword` | local + external | Số thật chỉ có khi phát hành | Runbook có phương án sao lưu/khôi phục và hạn chế `hasPassword`; số thật để mở | runbook | — |

To code: AC01, AC03 (phần runbook). External: AC02, số thật của AC03 (blocker, ticket giữ `in-progress`).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |
| — | không đổi | — | — |

New errors to handle: —.

## 4. Screens / modules

- Migration đổi đúng 3 bảng: `users` (Khách hàng `ACTIVE` chưa xác thực → `PENDING`, `password_hash` null, `session_version + 1`), `refresh_tokens` và `auth_email_tokens` còn dùng được của họ (`revoked_at` = thời điểm chạy).
- Mọi thao tác Auth đổi trạng thái hay mật khẩu đều tăng `session_version` (`prisma-account.repository.ts`), nên "chưa ai chạm sau chuyển đổi" = `PENDING`, không mật khẩu, version = bản sao lưu + 1.
- Repo chưa có pipeline deploy: CI chỉ `migrate deploy` trên DB rỗng. Bước sao lưu phải nằm trong runbook, chạy tay trước `migrate deploy`.

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | AC01 | Sao lưu ở đâu | script chạy tay trước migrate / sửa migration đã merge để tự chép | Script + runbook; không sửa migration đã áp dụng ở DB dev | Script chạy tay theo runbook; không sửa migration | user G1, 2026-12-16 | no |
| Q2 | AC01 | Khôi phục Tài khoản đã được chủ email kích hoạt sau chuyển đổi | ghi đè / bỏ qua và đếm | Bỏ qua: ghi đè sẽ xoá mật khẩu chủ email vừa đặt | Bỏ qua và đếm Tài khoản đã đổi sau chuyển đổi | user G1, 2026-12-16 | no |
| Q3 | AC01 | Bản sao lưu chứa hash mật khẩu và token hash trong DB | giữ tới khi kiểm thử sau chuyển đổi đạt, tối đa 7 ngày / giữ lâu hơn | Xoá schema sao lưu khi kiểm thử đạt, chậm nhất 7 ngày; chỉ chủ DB đọc được | Xoá schema sao lưu khi kiểm thử đạt, chậm nhất 7 ngày | user G1, 2026-12-16 | no |
| Q4 | AC01 | Sao lưu toàn DB | chỉ script / thêm bản chụp toàn DB | Thêm: chụp toàn DB (PITR hoặc `pg_dump`) trước, script là đường khôi phục nhanh | Chụp toàn DB + script | default: 08-operations §9 "PostgreSQL managed có backup tự động và PITR" | no |
| Q5 | AC02 | AC02 phụ thuộc đợt phát hành | chờ / tiếp tục, giữ mở | Tiếp tục; Ticket giữ `in-progress`, PR giao một phần | Tiếp tục | user, 2026-12-15 | no |
| Q6 | — | Chỗ đặt runbook | `supporting/guides/` / ADR | `docs/supporting/guides/legacy-auth-conversion-runbook.md` (quy trình tay, xoá khi hết dùng) | guides/ | default: docs-structure.md "Hướng dẫn" | no |

New glossary terms: none.

## 6. Plan (lite mode only)

Mode: lite. One slice `S1`.

| AC | Files (new / changed) | Change | Unit / component tests | E2E | Visual | Real API |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | `scripts/legacy-auth-backup.sql`, `scripts/legacy-auth-restore.sql` (mới) | Sao lưu: tạo schema `legacy_auth_backup` (lỗi nếu đã có), chép dòng `users`, token còn dùng được theo đúng điều kiện migration, ghi thời điểm. Khôi phục: trong một giao dịch, chỉ dòng chưa ai chạm; trả lại `ACTIVE`, hash, version, token; thu hồi token email tạo sau sao lưu; báo số khôi phục/bỏ qua | `test/system/auth/legacy-auth-backup-restore.e2e-spec.ts`: TC-LAC-001 sao lưu → migration → khôi phục trả mọi dòng đã chuyển về đúng trước migration; TC-LAC-002 Tài khoản đã kích hoạt sau chuyển đổi bị bỏ qua, giữ mật khẩu mới; TC-LAC-003 dòng không thuộc nhóm chuyển không đổi; TC-LAC-004 sao lưu lần hai lỗi, khôi phục lần hai không đổi gì | — | — | — |
| AC02 | `docs/supporting/guides/legacy-auth-conversion-runbook.md` | Bước kiểm thử sau chuyển đổi, kiểm kê sau và bảng ghi số; chạy thật khi phát hành | TC-LAC-006: runbook có bước kiểm thử sau chuyển đổi và bảng số trước/sau (grep); kết quả thật: blocker | — | — | — |
| AC03 | `docs/supporting/guides/legacy-auth-conversion-runbook.md` (mới), `docs/supporting/guides/README.md`, `scripts/legacy-auth-inventory.sql` (comment) | Runbook: chụp toàn DB, kiểm kê trước, sao lưu, `migrate deploy`, kiểm kê sau, kiểm thử sau chuyển đổi, khôi phục khi cần, xoá sao lưu, chỗ ghi số; nêu xoá mật khẩu không đảo ngược bằng SQL và hạn chế `hasPassword` | `test/system/auth/legacy-auth-backup-restore.e2e-spec.ts`: TC-LAC-005 lệnh trong runbook chạy được theo đúng thứ tự trên schema tạm | — | — | — |

Test design: `.delivery/104-legacy-auth-data-conversion/test-design.json`. Shared-environment writes: none (schema tạm trong `be_demo_test`).

## 7. Source change history

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |
