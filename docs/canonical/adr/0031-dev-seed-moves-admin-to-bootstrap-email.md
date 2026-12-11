---
status: accepted
date: 2026-12-11
implementation: done
supersedes: [0023]
superseded-by: []
---

# Seed ngoài production chuyển Admin sang email bootstrap

## Bối cảnh

[ADR 0023](./0023-split-identity-into-auth-and-user-profile.md) quy định seed bỏ qua khi đã có Admin khác email. Chủ dự án làm việc trên nhiều máy, mỗi DB local có một Admin với email và mật khẩu khác nhau. Đặt cùng một `ADMIN_BOOTSTRAP_EMAIL` trên mọi máy chưa đủ: máy nào đã có Admin cũ thì seed bỏ qua, nên các máy không dùng chung một Admin được.

Chủ dự án quyết định ngày 2026-12-11.

## Quyết định

Thay câu "seed bỏ qua khi đã có Admin khác" của ADR 0023, chỉ cho môi trường không phải production:

- Khi `NODE_ENV` khác `production` và đã có Admin khác email, `npm run db:seed` đổi email của Admin đó thành `ADMIN_BOOTSTRAP_EMAIL`, đặt lại mật khẩu theo `ADMIN_BOOTSTRAP_PASSWORD`, tăng `sessionVersion` và thu hồi refresh token để phiên cũ hết hiệu lực, như khi đổi mật khẩu. Hệ thống vẫn có đúng một Admin.
- Khi email bootstrap đã thuộc về một Tài khoản không phải Admin, seed dừng với lỗi và không sửa gì; người chạy xử lý tay. Quy tắc này áp dụng ở mọi môi trường, kể cả khi chưa có Admin: seed không còn nâng Tài khoản đó lên Admin.
- Production giữ nguyên hành vi của ADR 0023: đã có Admin khác email thì bỏ qua và in cảnh báo.
- Admin đã đúng email bootstrap thì vẫn không bị ghi đè mật khẩu.
- `.env.example` chứa email và mật khẩu Admin dev dùng chung. Đây là giá trị local, không dùng cho production.

Các quyết định khác của ADR 0023 giữ nguyên.

## Các phương án đã cân nhắc

- Giữ ADR 0023 và in cảnh báo, máy cũ tự chạy `prisma migrate reset`: không phải sửa ADR, nhưng mất dữ liệu local trên mỗi máy cũ.
- Mỗi máy tự sửa Admin bằng tay: không cần code, nhưng dễ quên và lặp lại ở mọi máy.
- Seed chuyển Admin sang email bootstrap ngoài production (chọn): một lệnh đưa mọi máy về cùng Admin, không mất dữ liệu khác.

## Hệ quả

- Chạy seed trên DB dev sẽ đổi email và mật khẩu của Admin hiện có nếu `.env` khai email khác. Ai dùng DB dev chung với người khác cần biết điều này.
- Seed dựa vào `NODE_ENV=production` để không đổi Admin thật. Chạy seed trên DB production mà quên đặt `NODE_ENV` thì Admin thật bị đổi email và mật khẩu.
- `npm run db:sync` (migrate deploy, generate, seed) là lệnh chạy tay sau mỗi lần pull; không có git hook tự chạy.
