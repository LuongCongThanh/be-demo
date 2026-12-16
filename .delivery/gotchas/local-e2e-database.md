# DB cho E2E ở máy

Cách chạy E2E: `docs/canonical/testing/strategy.md` → *Chạy ở máy*. Những điều tài liệu đó chưa nói:

- DB dev `nestjs_demo` của chủ dự án lệch với `dev`; E2E và migration không được chạm vào nó.
- User DB của app không có quyền `CREATEDB`, nên bước `createdb be_demo_test` cần superuser Postgres. Thiếu DB thì hỏi người dùng tạo, không tự đổi role.
- Cần SQL cho migration thì dùng `prisma migrate diff … --script`, vì `migrate dev` ghi vào DB dev.
