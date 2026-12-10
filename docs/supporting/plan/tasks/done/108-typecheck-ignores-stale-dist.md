---
status: done
pr: #263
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

- [x] Có `dist/` cũ chứa file đã xoá khỏi `src/`: `npm run typecheck` báo lỗi import.
- [x] `npm run build`, `npm run start:prod`, `npm test`, `npm run test:e2e` vẫn chạy.
- [x] Ghi cách làm vào `docs/canonical/conventions/coding-style-conventions.md` (mục alias).

## Kế hoạch

- Đổi điều kiện `types` của `#src/*` trong `package.json` thành `["./src/*", null]`: TypeScript thử `./src/*`, không có file thì dừng ở `null` thay vì đi tiếp sang `default` (`./dist/*`). Node bỏ qua điều kiện `types` nên runtime giữ nguyên.
- Kiểm bằng tay: tạo `dist/zz-stale.{js,d.ts}` và một file trong `src/` import `#src/zz-stale.js` → trước khi sửa `npm run typecheck` đạt, sau khi sửa báo `TS2307`.
- Ghi cách làm vào mục alias của `coding-style-conventions.md`.
- Branch: `chore/108-typecheck-ignores-stale-dist`. File trong phạm vi: `package.json`, `docs/canonical/conventions/coding-style-conventions.md`, file Ticket này và bảng `docs/supporting/plan/README.md`.
- Rủi ro: công cụ khác đọc khối `imports` có thể xử lý mảng có `null` khác TypeScript. Đã xét: Node bỏ qua điều kiện `types`; Vitest resolve `#src` qua `resolve.alias`; oxlint so khớp tên import, không resolve; `tsx` vẫn nạp được `#src/...`.

## Kết quả

- `package.json`: `imports["#src/*"].types` thành `["./src/*", null]`. Khi `src/` không có file, TypeScript dừng ở `null` và báo `TS2307` thay vì nhận `.d.ts` cũ trong `dist/`.
- Kiểm bằng tay với `dist/zz-stale.{js,d.ts}` và một import `#src/zz-stale.js`: trước khi sửa `npm run typecheck` đạt, sau khi sửa báo `TS2307`.
- `npm run build` đạt, `npm run start:prod` khởi động được, `npm test` 696/696 đạt. `npm run test:e2e` ở máy có 28 lỗi `Invalid URL` trong 4 file auth, giống hệt trên `dev` (do `.env` cục bộ), không do thay đổi này.
- Node, `tsx`, Vitest (`resolve.alias`) và oxlint vẫn resolve `#src` như cũ.
- Cách làm ghi ở [coding-style-conventions.md §4](../../../../canonical/conventions/coding-style-conventions.md#4-import-alias-src--dùng-ở-mọi-nơi), lỗi đã gặp số 3.
- Chưa có kiểm tra tự động giữ phần tử `null`; nếu cần thì mở Ticket riêng.
