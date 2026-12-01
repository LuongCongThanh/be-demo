# Report: 67 `agents:check` trên checkout Windows không có symlink

## Đã làm

- `scripts/sync-agent-configs.mjs`:
  - `symlinkStubs(root)`: một lần `git ls-files -s -z` tìm mục mode `120000` mà trên đĩa là file thường (checkout `core.symlinks=false`), đọc đường dẫn đích từ nội dung file.
  - `throughStubs(path, stubs)`: đổi đường dẫn đi qua stub thành đường dẫn dưới đích.
  - `listFiles` đi theo stub như symlink thật; `discoverMirrorEntries` và `syncMirrors` dùng đường dẫn đã resolve, nên `check`, `watch` và `sync` cho kết quả như trên Linux. Không có điều kiện `process.platform` trong logic so sánh.
  - `sync` không ghi lại stub: mirror qua stub trỏ đúng file nguồn nên đã khớp.
- Hai lỗi Windows có sẵn mà job mới lộ ra: frontmatter của flow có CRLF không đọc được (`readOptional` chuẩn hoá `\r\n`), và message dùng `\` (`displayPath` luôn dùng `/`).
- `ci.yml`: job `agent-config-windows` (`windows-latest`, `core.symlinks false` trước checkout) chạy test của script và `agents:check`.

## Kiểm tra

- 3 test mới trong `scripts/sync-agent-configs.test.mjs` dựng repo git tạm có stub (file chứa đường dẫn, index mode `120000`): `check` đạt khi khớp, báo lệch khi sửa tay một mirror, `sync` giữ stub và hội tụ. Trước bản sửa cả ba fail với `ENOTDIR`. `agents:test`: đạt.
- Clone repo với `git clone -c core.symlinks=false` (mô phỏng Windows): bản cũ của script fail `ENOTDIR … .claude/skills/api-security-review/SKILL.md`; bản mới thoát 0, và báo `Project skills/vitest/SKILL.md: content or file mode differs` khi sửa tay `.github/skills/vitest/SKILL.md`.
- `lint`, `typecheck`, `prettier --check` đạt.

## Còn lại cho người có quyền admin

Thêm `agent-config-windows` vào required check của `dev` (đổi branch protection là việc chỉ người làm):

```bash
gh api -X POST repos/LuongCongThanh/be-demo/branches/dev/protection/required_status_checks/contexts -f 'contexts[]=agent-config-windows'
```
