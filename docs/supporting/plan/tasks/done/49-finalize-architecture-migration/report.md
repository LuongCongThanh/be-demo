# Report: task 49, hoàn tất chuyển đổi kiến trúc

## Thay đổi

- Script lint: bỏ `MIGRATED_MODULES`, `MAX_LINES_TEMPORARY_EXEMPT`, mục `<module>/<feature>` và các kiểm tra của chúng; luật 1-6 áp cho mọi thư mục dưới `src/modules/` (7 module, kể cả `payment` xây mới). `MODULE_FEATURES` giữ lại vì mô tả cấu trúc feature. `oxlint.json` sinh lại, chỉ đổi thứ tự override.
- Probe `scripts/oxlint-boundaries/boundaries.spec.ts`: bỏ probe "module chưa chuyển đổi" và nhóm "max-lines exemption guard"; probe của bảy luật giữ nguyên, không thêm probe mới.
- Rule agent: gỡ Migration status và dòng "Migrated modules" (`module-architecture.md`); viết lại câu cũ trong `coding-style.md`, `error-logging.md`, `api-conventions.md` (Repository layer, Prisma types, `prisma.$transaction`, mock `PrismaService`), `prisma-schema.md` (`paths` đổi sang `infrastructure/**`).
- `docs/canonical/conventions/`, `docs/canonical/architecture/`: bỏ "xem Migration status", "module chưa chuyển đổi", marker "(có từ task 39/40)"; `api-crud-walkthrough.md` viết lại theo Port, adapter, mapper, `TransactionRunner`.
- `RefreshTokenCookie` chuyển từ `identity/auth/storefront/controllers/` sang `identity/auth/presentation/refresh-token-cookie.ts` (chỉ đổi import; hành vi, route, Swagger không đổi).
- Task chuyển sang `done/`, `docs/supporting/plan/README.md` sửa (hàng 45 và 49 sang bảng done, số đếm 12 todo / 40 done), map ghi "Đã triển khai xong" kèm PR.

## Kiểm tra

- `typecheck`, `build`, `lint` (0 lỗi, một cảnh báo `no-explicit-any` có sẵn), `lint:boundaries:check`, `agents:sync` + `agents:check`, `prettier --check .`: đạt.
- `npm test`: 54 file, 440 test đạt (giảm 2 vì bỏ hai test của cơ chế tạm).
- `openapi:write` + `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated" src/modules | grep -v /infrastructure/` rỗng; `grep -rn "throw new [A-Za-z]*Exception" src/modules` chỉ còn trong `admin/`, `storefront/`, `presentation/`.
- `npm run test:e2e` chỉ chạy trên CI.

## Ghi nhận, không sửa

- Chưa thêm luật "`application/**` không import `storefront/**` hoặc `admin/**`" vì `catalog/product/application/product.service.ts` import `StorefrontVariantResponseDto` từ `catalog/product/storefront/dto/`; cần đưa kiểu đó về `domain/` hoặc `presentation/` trước.
- `AuditLogService.record(tx, entry)` còn chữ ký cũ nhận `tx`.
- Bảng `users` chưa có chủ sở hữu duy nhất (access và internal-account vẫn đọc/ghi cùng auth).
- Các bug ghi ở báo cáo task 48 (Google login không kiểm `lockedUntil`, token đặt lại mật khẩu xoá rồi tạo không trong giao dịch, thiếu helper gộp `endSessions` với `revokeRefreshTokens`) và việc thiếu unit test cho service/adapter mới chưa xử lý.
