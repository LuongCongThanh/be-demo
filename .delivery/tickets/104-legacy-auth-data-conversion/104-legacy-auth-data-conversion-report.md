# 104-legacy-auth-data-conversion: Report — results, evidence, review

| | |
| --- | --- |
| Ticket | [104-legacy-auth-data-conversion](../../../docs/supporting/plan/tasks/todo/104-legacy-auth-data-conversion.md) — Chuyển dữ liệu Auth cũ, bảo toàn mật khẩu chưa rõ nguồn gốc |
| Code | `docs/104-legacy-auth-backup-runbook` — commits: `git log --oneline --grep "104"` (lần trước: `1a358eec`, PR #264) |
| Date | 2026-12-16 |
| Mode | lite |
| Results | unit — · e2e 12/12 (8 test mới + 4 test migration cũ) · diễn tập `psql` 1/1 · real API — |

## 1. Summary

AC01 đạt: có script sao lưu đúng nhóm migration sẽ đổi, script khôi phục từ bản sao lưu đó, test diễn tập sao lưu → migration → khôi phục trên schema tạm, và một lần chạy đúng lệnh `psql` của runbook trên schema tạm. AC03 đạt phần làm được trước phát hành: runbook có phương án sao lưu/khôi phục và hạn chế `hasPassword`. AC02 và số dòng thật của AC03 bị chặn: chỉ có khi đợt phát hành Auth phối hợp chạy trên DB thật; Ticket giữ `in-progress`.

## 2. Results per AC

| AC | Short text | Tests | Data | Result | Evidence |
| --- | --- | --- | --- | --- | --- |
| AC01 | Sao lưu và khôi phục đã thử trên môi trường kiểm soát | `test/system/auth/legacy-auth-backup-restore.e2e-spec.ts`, TC-LAC-001..004 | schema tạm trong `be_demo_test` | ✅ | `evidence/104-legacy-auth-data-conversion/e2e/AC01/`, `.delivery/104-legacy-auth-data-conversion/logs/psql-rehearsal.log` |
| AC02 | Kiểm thử sau chuyển đổi và số dòng thật khi triển khai | TC-LAC-006 (runbook có bước và bảng ghi) | — | ⏸ blocked: chờ đợt phát hành | `evidence/104-legacy-auth-data-conversion/e2e/AC02/`, mục 3 |
| AC03 | Phương án sao lưu/khôi phục, hạn chế `hasPassword`; số thật khi triển khai | `test/system/auth/legacy-auth-backup-restore.e2e-spec.ts`, TC-LAC-005 | schema tạm | ✅ phần runbook; số thật ⏸ | `evidence/104-legacy-auth-data-conversion/e2e/AC03/`, `docs/supporting/guides/legacy-auth-conversion-runbook.md` |

Evidence index: `evidence/104-legacy-auth-data-conversion/INDEX.md`. Look first: `scripts/legacy-auth-restore.sql` (điều kiện "chưa ai chạm"), runbook.

## 3. External requests

**[104 / AC02] Số dòng thật và kiểm thử sau chuyển đổi chỉ có ở đợt phát hành Auth phối hợp — chờ (2026-12-16)**

- **AC:** AC02 — "Kiểm thử sau chuyển đổi … Ghi số dòng thực tế và kết quả vào `## Kết quả` khi triển khai."
- **What fails or is missing:** Migration chưa chạy trên DB thật nào; `dev` chưa merge vào `main`, chưa có pipeline deploy.
- **Impact:** AC02 và số trước/sau của AC03 chưa có; Ticket 104 giữ `in-progress`.
- **Needed:** Người phát hành chạy runbook bước 1–8 ở đợt phát hành Auth phối hợp (ADR 0026), điền bảng Kết quả của runbook.
- **We will then:** chép kết quả vào `## Kết quả` của Ticket 104, xoá runbook, đóng Ticket.

## 4. Code review

### 4.1 Standards

| # | Severity | File:line | Finding | Standard | Verdict |
| --- | --- | --- | --- | --- | --- |
| S1 | nên sửa | `scripts/legacy-auth-restore.sql` | Hai CTE cùng sửa `auth_email_tokens`; rời nhau trên thực tế nhưng câu lệnh không bảo đảm | — (độ đúng SQL) | fixed: loại id trong bản sao lưu khỏi `revoked_new_email_tokens` |
| S2 | nên sửa | `scripts/legacy-auth-backup.sql` | `REVOKE … ON SCHEMA` không phủ bảng; quyền mặc định của DB managed có thể cấp đọc | — (bảo mật) | fixed: REVOKE trên mọi bảng + bước `\dp` trong runbook |
| S3 | nit | `scripts/legacy-auth-backup.sql:13` | `now()` là lúc giao dịch bắt đầu | — | fixed: `clock_timestamp()` |
| S4 | nên sửa | runbook | Tài khoản tạo giữa bước 3 và 4 bị đổi mà không có bản sao lưu | — | fixed: dừng traffic Auth bước 2–5, bước 5 phát hiện |
| S5 | nit | `legacy-auth-backup-restore.e2e-spec.ts` | Chép `insertUser` và vòng nạp migration từ test migration cũ; điều kiện chọn dòng ở ba nơi | smell: Duplicated Code, Shotgun Surgery | reported: hai file, comment ba nơi, test đếm chặn lệch |

### 4.2 Spec

| # | Kind (missing / out of scope / possibly wrong) | File:line | Finding | AC line | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | missing | test | Từng điều kiện khôi phục (email, `session_version`) và token đã dùng không có test riêng | AC01 | fixed: 2 Tài khoản + 1 token mới; đột biến bỏ từng điều kiện làm 3 test đỏ |
| P2 | missing | TC-LAC-005 | Chỉ chạy kiểm kê một lần | AC03 "chạy được theo đúng thứ tự" | fixed: kiểm kê trước/sau, so với số sao lưu |
| P3 | missing | runbook | Test chạy qua `pg`, chưa qua `psql --single-transaction` | AC01 "đã thử trên môi trường kiểm soát" | fixed: diễn tập `psql`, `logs/psql-rehearsal.log` |
| P4 | nit | TC-LAC-003 | Một assert chỉ kiểm hằng số của test | — | fixed: bỏ |
| P5 | nit | `scripts/legacy-auth-restore.sql:1` | Nên nói ngay đầu là chỉ dùng được khi có bản sao lưu | "không mô tả xoá mật khẩu là … đảo ngược được bằng SQL" | fixed |
| P6 | nit | TC-LAC-006 | Kiểm nội dung runbook bằng grep, không phải test | AC02 | reported: `logs/command-checks.json` |

### 4.3 AC ↔ test

| AC | Tests that assert the outcome | Enough? | Notes |
| --- | --- | --- | --- |
| AC01 | TC-LAC-001..004 (giá trị dòng trước/sau, số đếm, từng nhánh bỏ qua, chạy lại) + diễn tập `psql` | đủ | |
| AC02 | TC-LAC-006 (runbook) | chưa: blocker | Chạy thật ở đợt phát hành |
| AC03 | TC-LAC-005 (kiểm kê trước/sau) | đủ phần runbook | Số thật: blocker |

### 4.4 Scope

`check-scope.mjs`: SCOPE OK (7 file kế hoạch). `sinceRef` đặt lại null vì lần giao trước đã có trên `dev` (lý do trong `state.notes`). Không có shared file.

### 4.5 Requested changes

| Date | Request | Files | Tests |
| --- | --- | --- | --- |
| 2026-12-15 | Runbook sao lưu/khôi phục, thử khôi phục trên DB local; số thật để đợt phát hành | `scripts/legacy-auth-{backup,restore}.sql`, runbook, test | TC-LAC-001..006 |

## 5. Risks and open items

| # | Item | Severity | Owner |
| --- | --- | --- | --- |
| 1 | Bước sao lưu là bước tay trước `migrate deploy`; quên thì chỉ còn bản chụp toàn DB (bước 1) | trung bình | người phát hành |
| 2 | Schema `legacy_auth_backup` chứa hash mật khẩu và token: xoá chậm nhất 7 ngày sau sao lưu | trung bình | người phát hành |
| 3 | Đã diễn tập trên schema tạm, chưa trên bản sao DB thật cỡ thật | thấp | người phát hành |

## 6. Data left on shared environments

Không có. Test tạo và xoá schema tạm trong `be_demo_test` local.

## 7. Re-run

```bash
set -a && . ./.env.test && set +a
npx vitest run --config ./vitest.config.e2e.ts test/system/auth/legacy-auth-backup-restore.e2e-spec.ts test/system/auth/legacy-auth-conversion-migration.e2e-spec.ts
```
