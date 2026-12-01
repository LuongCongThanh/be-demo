---
status: ready-for-agent
pr:
blocked-by: []
---

# `agents:check` chạy được trên checkout Windows không có symlink

**Blocked by:** —

**What to build:** `npm run agents:check` (và hook pre-commit gọi nó) đạt trên checkout Windows có `core.symlinks=false`, đồng thời vẫn phát hiện lệch cấu hình agent như trên Linux. Thêm một job CI `windows-latest` để không tái phát.

**Nguồn:** retro workspace `docs/research/retros/2026-12-01-plan-review-and-phase-0.md` mục 1: mọi commit trên checkout Windows của người dùng fail ở pre-commit với `Expected a regular file: .agents/skills/api-security-review`, buộc người dùng commit bằng `--no-verify`.

Work Item: `P0-FND-BE-WIN` trong Phase 0 (workspace `docs/business-implementation/phases/phase-0.md`).

## Hiện trạng

- Git lưu 5 mirror dưới dạng symlink (mode `120000`) trỏ tới thư mục skill nguồn: `.claude/skills/{api-security-review,docker-compose-patterns,nestjs-best-practices,prisma-database-setup,vitest}` → `.agents/skills/<tên>/`. Với `core.symlinks=false`, Git checkout mỗi mirror thành một file text nhỏ chứa đường dẫn đích.
- `listFiles()` (dòng 71–73) chỉ đi theo symlink khi `entry.isSymbolicLink()`; mirror dạng file text bị coi là file thường, và `fileState()` (dòng 121–122) gặp đường dẫn nguồn tương ứng là một thư mục nên ném `Expected a regular file: .agents/skills/<tên>`.

## Việc cần làm

1. Tách một hàm nhận diện "stub symlink": file thường mà `git ls-files -s <path>` báo mode `120000` (đọc một lần cho cả repo, không gọi git cho từng file). Đọc đường dẫn đích từ nội dung file và để `listFiles()` đi theo nó như symlink thật. Một trách nhiệm cho một hàm; không rải điều kiện `process.platform` trong logic so sánh.
2. `check` so sánh mirror với nguồn qua đích đã resolve, nên kết quả trên Windows và Linux giống nhau. `sync` trên checkout không có symlink ghi bản copy cho mirror, không tạo lại symlink.
3. Test (`node scripts/sync-agent-configs.mjs test` hoặc vitest cạnh script): dựng thư mục tạm với một stub symlink (file chứa đường dẫn, kèm git index mode `120000`), kiểm tra `check` đạt khi khớp và báo lệch khi mirror sai.
4. `.github/workflows/ci.yml`: job `agent-config-windows` trên `windows-latest` chạy `git config core.symlinks false`, checkout, `npm ci`, `npm run agents:check`. Thêm job vào danh sách check bắt buộc sau khi xanh.

## Tiêu chí nghiệm thu

- [ ] Trên checkout Windows có `core.symlinks=false`, `npm run agents:check` thoát 0 khi không có lệch, và thoát khác 0 khi sửa tay một mirror.
- [ ] Job CI `agent-config-windows` xanh; job `agent-config` trên Linux giữ nguyên kết quả.
- [ ] `npm run agents:test`, `npm run lint`, `npm run typecheck` đạt.
- [ ] `prettier --check` và kiểm tra link Markdown đạt.
