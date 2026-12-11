---
status: in-progress
pr:
blocked-by: []
---

# Admin dev cố định trên mọi máy và lệnh `db:sync`

Cross-repo blocked by: —

## Yêu cầu

**Vấn đề.** Chủ dự án làm việc trên nhiều máy, mỗi DB local có một Admin khác nhau. Seed bỏ qua khi đã có Admin khác email ([ADR 0023](../../../../canonical/adr/0023-split-identity-into-auth-and-user-profile.md)), nên đổi `ADMIN_BOOTSTRAP_EMAIL` không đưa được các máy về cùng một Admin. Sau khi pull cũng chưa có một lệnh duy nhất để áp migration và seed. Quyết định: [ADR 0031](../../../../canonical/adr/0031-dev-seed-moves-admin-to-bootstrap-email.md). Chủ dự án duyệt ngày 2026-12-11.

**Phạm vi.**

- [x] `.env.example` khai Admin dev dùng chung: `thanh.luong.admin@yopmail.com` / `Thanh@123456789` (qua được `@IsStrongPassword()`). CI và `.env.test.example` giữ nguyên.
- [x] Seed Admin ngoài production (`NODE_ENV` khác `production`): đã có Admin khác email thì đổi email Admin đó sang email bootstrap, đặt lại mật khẩu, tăng `sessionVersion`.
- [x] Email bootstrap đã thuộc Tài khoản khác: seed dừng với lỗi nêu loại Tài khoản, không sửa gì.
- [x] Production giữ hành vi cũ: bỏ qua và in cảnh báo. Admin đã đúng email không bị ghi đè mật khẩu.
- [x] `npm run db:sync`: `prisma migrate deploy` → `prisma generate` → `db:seed`. Chạy tay sau khi pull, không có git hook.
- [x] Test: unit cho từng nhánh seed Admin; e2e chuyển Admin trên DB thật.
- [x] Tài liệu: ADR 0031, `architecture/modules/auth.md`, `architecture/12-configuration.md`, `business/02-actors-permissions.md`, README.

**Ngoài phạm vi.** Git hook tự migrate/seed khi pull; seed thêm dữ liệu cố định khác (Quản lý shop, Khách hàng, Voucher); thay đổi seed catalog.
