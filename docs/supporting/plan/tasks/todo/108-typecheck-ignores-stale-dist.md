---
status: todo
pr:
blocked-by: []
---

# Typecheck không được dùng `.d.ts` cũ trong `dist/` khi file nguồn đã bị xoá

## Yêu cầu

**Blocked by:** —

**Nguồn:** phát hiện khi review cây thư mục `auth` ngày 2026-12-10 (ADR 0029).

### Vấn đề

`package.json` khai báo `"imports": { "#src/*": { "types": "./src/*", "default": "./dist/*" } }`. Khi một import `#src/...` trỏ tới file đã xoá hoặc đổi tên trong `src/`, TypeScript rơi về `dist/**/*.d.ts` còn sót từ lần `npm run build` trước (xác nhận bằng `tsc --traceResolution`). Vì vậy `npm run typecheck` ở máy vẫn đạt dù import đã hỏng; chỉ CI (không có `dist/`) hoặc lúc chạy app mới lộ lỗi.

### Phạm vi

- Làm `npm run typecheck` báo lỗi khi import `#src/...` không có file trong `src/`, dù `dist/` còn tồn tại. Hướng có thể: sửa điều kiện `imports` để TypeScript không dùng nhánh `default`, hoặc xoá `dist/` trước khi typecheck.
- Không đổi đường dẫn runtime của app đã build (`node dist/...`).

### Tiêu chí hoàn tất

- [ ] Có `dist/` cũ chứa file đã xoá khỏi `src/`: `npm run typecheck` báo lỗi import.
- [ ] `npm run build`, `npm run start:prod`, `npm test`, `npm run test:e2e` vẫn chạy.
- [ ] Ghi cách làm vào `docs/canonical/conventions/coding-style-conventions.md` (mục alias).
