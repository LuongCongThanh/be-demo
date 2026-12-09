---
status: done
pr: #162
blocked-by:
  - 45-migrate-cart
  - 46-migrate-checkout
  - 48-migrate-identity-auth
---

# Hoàn tất chuyển đổi kiến trúc

## Yêu cầu

**Blocked by:** 45-migrate-cart, 46-migrate-checkout, 48-migrate-identity-auth

**What to build:** Dọn phần chuyển tiếp sau khi mọi module đã chuyển đổi, để rule và tài liệu chỉ còn mô tả một kiến trúc.

**Quyết định nguồn:** [Bộ tài liệu chuẩn cho toàn src](../../../archive/README.md) (mục Bổ sung về rule agent), [Bộ luật lint bắt buộc và lộ trình bật](../../../archive/README.md).

### Đọc trước khi làm (bắt buộc với mọi agent: Claude Code, Codex, Copilot)

1. Rule kiến trúc: [`.claude/rules/module-architecture.md`](../../../../../.claude/rules/module-architecture.md) và quyết định [ADR 0015](../../../../canonical/adr/0015-one-layered-architecture-for-every-module.md).
2. Map quyết định: [Chuẩn kiến trúc thống nhất cho toàn `src/modules`](../../../archive/README.md) và các ticket được link trong spec này. Ticket là nguồn quyết định; spec này không được mâu thuẫn với ticket.
3. **Đối chiếu code hiện tại trước khi sửa.** Nếu code khác với mô tả trong spec (file đã đổi tên, đã có người làm một phần...), dừng lại và hỏi người dùng, không tự suy diễn.
4. Quy trình Git của repo: branch từ `dev`, Conventional Commit, PR vào `dev`, squash merge. **Không** ghi attribution AI/agent trong commit hay PR.

### Việc cần làm

1. Kiểm danh sách module đã chuyển đổi trong script lint và mục **Migrated modules** của rule đủ cả 6 module (catalog, identity, voucher, cart, inventory, checkout); đổi script để mặc định áp luật cho **mọi** module trong `src/modules/` (module mới tự được bảo vệ).
2. Danh sách tạm `max-lines` phải rỗng; xoá cơ chế danh sách tạm khỏi script.
3. Gỡ mục Migration status và các câu chuyển tiếp ("In modules covered by module architecture ...") trong `.claude/rules/module-architecture.md`, `coding-style.md`, `error-logging.md`, `api-conventions.md`, `prisma-schema.md`; xoá các câu cũ đã lỗi thời ("Do not add a Repository layer", "throw `NotFoundException` in the service", "inject `PrismaService` in the service"...). Chạy `npm run agents:check`.
4. Rà `docs/canonical/conventions/` và `docs/canonical/architecture/` lần cuối: không còn mô tả kiểu cũ (service gọi Prisma, `services/admin`, truyền `tx`).
5. `grep -rnE "PrismaService|#src/generated" src/modules | grep -v /infrastructure/` → rỗng; `grep -rn "throw new [A-Za-z]*Exception" src/modules` chỉ còn trong `admin/`, `storefront/`, `presentation/`.

### Tiêu chí nghiệm thu

- [ ] `npm run build`, `typecheck`, `lint`, `lint:boundaries:check`, `test`, `test:e2e`, `agents:check` đạt; Swagger diff rỗng.
- [ ] Hai lệnh grep ở trên cho kết quả đúng.
- [ ] Map [Chuẩn kiến trúc thống nhất cho toàn `src/modules`](../../../archive/README.md) được ghi chú "đã triển khai xong" kèm PR.

## Kết quả

### Report: task 49, hoàn tất chuyển đổi kiến trúc (`report.md`)

#### Thay đổi

- Script lint: bỏ `MIGRATED_MODULES`, `MAX_LINES_TEMPORARY_EXEMPT`, mục `<module>/<feature>` và các kiểm tra của chúng; luật 1-6 áp cho mọi thư mục dưới `src/modules/` (7 module, kể cả `payment` xây mới). `MODULE_FEATURES` giữ lại vì mô tả cấu trúc feature. `oxlint.json` sinh lại, chỉ đổi thứ tự override.
- Probe `scripts/oxlint-boundaries/boundaries.spec.ts`: bỏ probe "module chưa chuyển đổi" và nhóm "max-lines exemption guard"; probe của bảy luật giữ nguyên, không thêm probe mới.
- Rule agent: gỡ Migration status và dòng "Migrated modules" (`module-architecture.md`); viết lại câu cũ trong `coding-style.md`, `error-logging.md`, `api-conventions.md` (Repository layer, Prisma types, `prisma.$transaction`, mock `PrismaService`), `prisma-schema.md` (`paths` đổi sang `infrastructure/**`).
- `docs/canonical/conventions/`, `docs/canonical/architecture/`: bỏ "xem Migration status", "module chưa chuyển đổi", marker "(có từ task 39/40)"; `api-crud-walkthrough.md` viết lại theo Port, adapter, mapper, `TransactionRunner`.
- `RefreshTokenCookie` chuyển từ `identity/auth/storefront/controllers/` sang `identity/auth/presentation/refresh-token-cookie.ts` (chỉ đổi import; hành vi, route, Swagger không đổi).
- Task chuyển sang `done/`, `docs/supporting/plan/README.md` sửa (hàng 45 và 49 sang bảng done, số đếm 12 todo / 40 done), map ghi "Đã triển khai xong" kèm PR.

#### Kiểm tra

- `typecheck`, `build`, `lint` (0 lỗi, một cảnh báo `no-explicit-any` có sẵn), `lint:boundaries:check`, `agents:sync` + `agents:check`, `prettier --check .`: đạt.
- `npm test`: 54 file, 440 test đạt (giảm 2 vì bỏ hai test của cơ chế tạm).
- `openapi:write` + `git diff --exit-code docs/openapi/openapi.json`: không khác biệt.
- `grep -rnE "PrismaService|#src/generated" src/modules | grep -v /infrastructure/` rỗng; `grep -rn "throw new [A-Za-z]*Exception" src/modules` chỉ còn trong `admin/`, `storefront/`, `presentation/`.
- `npm run test:e2e` chỉ chạy trên CI.

#### Ghi nhận, không sửa

- Chưa thêm luật "`application/**` không import `storefront/**` hoặc `admin/**`" vì `catalog/product/application/product.service.ts` import `StorefrontVariantResponseDto` từ `catalog/product/storefront/dto/`; cần đưa kiểu đó về `domain/` hoặc `presentation/` trước.
- `AuditLogService.record(tx, entry)` còn chữ ký cũ nhận `tx`.
- Bảng `users` chưa có chủ sở hữu duy nhất (access và internal-account vẫn đọc/ghi cùng auth).
- Các bug ghi ở báo cáo task 48 (Google login không kiểm `lockedUntil`, token đặt lại mật khẩu xoá rồi tạo không trong giao dịch, thiếu helper gộp `endSessions` với `revokeRefreshTokens`) và việc thiếu unit test cho service/adapter mới chưa xử lý.
