---
status: done
pr: #269
blocked-by: []
---

# Admin dev cố định trên mọi máy và lệnh `db:sync`

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Chủ dự án làm việc trên nhiều máy, mỗi DB local có một Admin khác nhau. Seed bỏ qua khi đã có Admin khác email ([ADR 0023](../../../../canonical/adr/0023-split-identity-into-auth-and-user-profile.md)), nên đổi `ADMIN_BOOTSTRAP_EMAIL` không đưa được các máy về cùng một Admin. Sau khi pull cũng chưa có một lệnh duy nhất để áp migration và seed. Quyết định: [ADR 0031](../../../../canonical/adr/0031-dev-seed-moves-admin-to-bootstrap-email.md). Chủ dự án duyệt ngày 2026-12-11.

**Phạm vi.**

- [x] `.env.example` khai Admin dev dùng chung: `thanh.luong.admin@yopmail.com` / `Thanh@123456789` (qua được `@IsStrongPassword()`). CI và `.env.test.example` giữ nguyên.
- [x] Seed Admin ngoài production (`NODE_ENV` khác `production`): đã có Admin khác email thì đổi email Admin đó sang email bootstrap, đặt lại mật khẩu, tăng `sessionVersion`.
- [x] Đổi Admin thì thu hồi luôn refresh token, như đổi mật khẩu.
- [x] Email bootstrap đã thuộc Tài khoản không phải Admin: seed dừng với lỗi nêu loại Tài khoản, không sửa gì, kể cả khi chưa có Admin (trước đây seed nâng Tài khoản đó lên Admin).
- [x] Production giữ hành vi cũ: bỏ qua và in cảnh báo. Admin đã đúng email không bị ghi đè mật khẩu.
- [x] `npm run db:sync`: `prisma migrate deploy` → `prisma generate` → `db:seed`. Chạy tay sau khi pull, không có git hook.
- [x] Test: unit cho từng nhánh seed Admin; e2e chuyển Admin trên DB thật.
- [x] Tài liệu: ADR 0031 (ghi chú tại câu bị thay trong ADR 0023), `architecture/modules/auth.md`, `architecture/05-auth-security.md`, `architecture/12-configuration.md`, `business/02-actors-permissions.md`, ngoại lệ giá trị dev dùng chung trong `conventions/config-environment-conventions.md`, README, `.github/copilot-instructions.md`.

**Ngoài phạm vi.** Git hook tự migrate/seed khi pull; seed thêm dữ liệu cố định khác (Quản lý shop, Khách hàng, Voucher); thay đổi seed catalog.

## Kế hoạch

- Branch `feature/111-fixed-dev-admin-seed` từ `dev`.
- Code: `prisma/seed-admin.ts` (các nhánh seed Admin), `prisma/seed.ts` (`allowTakeover` theo `NODE_ENV`, log), script `db:sync` trong `package.json`.
- Kiểm: unit `prisma/seed-admin*.spec.ts` cho từng nhánh; e2e `test/system/seed-admin-concurrency.e2e-spec.ts` đổi Admin trên DB thật và kiểm refresh token bị thu hồi.
- Rủi ro: chạy seed trên DB production mà không đặt `NODE_ENV=production` sẽ đổi Admin thật (ghi ở ADR 0031).

## Kết quả

- `ensureSingleAdminInTransaction` nhận `{ email, passwordHash, allowTakeover }`; `seed.ts` đặt `allowTakeover` khi `NODE_ENV` khác `production`. Đổi Admin thì tăng `sessionVersion` và thu hồi refresh token.
- Email bootstrap thuộc Tài khoản không phải Admin: seed dừng với lỗi ở mọi nhánh, không còn nâng Tài khoản đó lên Admin.
- `npm run db:sync` = `prisma migrate deploy` → `prisma:generate` → `db:seed`; `.env.example` khai Admin dev dùng chung.
- ADR 0031 (thay một phần ADR 0023) và tài liệu chuẩn đã đồng bộ.
- Kiểm: lint, typecheck, 755 unit test, e2e `test/system/seed-admin-concurrency.e2e-spec.ts` (3 test) trên `be_demo_test`; CI PR #269 pass toàn bộ. Đã chạy `db:sync` trên DB dev của chủ dự án: Admin `admin@example.com` chuyển sang email cố định.
