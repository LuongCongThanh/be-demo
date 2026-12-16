---
status: accepted
date: 2026-12-08
implementation: done
supersedes: []
superseded-by: [0031]
---

# Tách `identity` thành `auth` và `user-profile`, chia bảng `users` theo cột

## Bối cảnh

Module `identity` gộp ba feature (`auth`, `access`, `internal-account`) trong một `IdentityModule`. Đăng nhập, Vai trò, hồ sơ Khách hàng, sổ địa chỉ và việc Admin quản lý Quản lý shop nằm chung một chỗ, nên khó thấy ai chịu trách nhiệm phần nào. Route `/auth/*` dùng chung cho storefront và back-office lại nằm trong thư mục `storefront/`. Các Ticket 94–101 sắp viết lại phần lớn module này, nên cần ranh giới rõ trước khi làm.

## Quyết định

- Thay `identity` bằng hai module ngang hàng. **`auth`** lo xác thực và phân quyền cho cả hai bề mặt: mọi `/auth/*`, `PUT /me/password`, Phiên đăng nhập, token gửi qua email, Vai trò và Quyền. **`user-profile`** lo CRUD thông tin cá nhân của Tài khoản: `/me`, `/me/addresses`, `/admin/staff/*`, `/admin/customers/*`.
- Bảng `users` chia sở hữu **theo cột**. `auth` sở hữu email, mật khẩu, `google_subject`, Trạng thái Tài khoản, `session_version` và loại Tài khoản. `user-profile` sở hữu họ tên, số điện thoại, ngôn ngữ và bảng `customer_addresses`. `user-profile` được đọc cột của `auth` để hiển thị, không ghi.
- Phụ thuộc chỉ một chiều `user-profile → auth`. Tạo Tài khoản, đổi Trạng thái và thu hồi phiên đi qua `AuthService` (class công khai duy nhất của `auth`); audit của thao tác back-office do `user-profile` ghi.
- Module khác dùng guard JWT bằng cách import `AuthModule` (export `PassportModule`).
- Route dùng chung cho hai bề mặt đặt controller ở `presentation/controllers/` ([ADR 0015](./0015-one-layered-architecture-for-every-module.md)), không tách API riêng cho CMS và storefront.
- Bỏ CLI `create-admin`. Admin được tạo bằng `npm run db:seed` từ `ADMIN_BOOTSTRAP_EMAIL` và `ADMIN_BOOTSTRAP_PASSWORD`; seed bỏ qua khi đã có Admin khác (ngoài production, [ADR 0031](./0031-dev-seed-moves-admin-to-bootstrap-email.md) thay câu này: seed chuyển Admin đó sang email bootstrap). Điều này thay cách tạo Admin bằng CLI ghi ở [ADR 0022](./0022-two-fixed-roles-and-link-based-activation.md); phần còn lại của ADR 0022 giữ nguyên.
- Tên module là `user-profile` theo lựa chọn của chủ dự án, dù glossary tránh từ "user"; văn bản nghiệp vụ vẫn gọi là Tài khoản.

## Các phương án đã cân nhắc

- **`auth` sở hữu toàn bộ `users`**: `user-profile` chỉ còn là lớp vỏ gọi `auth` cho mọi lần ghi, kể cả đổi họ tên. Bị loại vì không tách được trách nhiệm nào thật.
- **`user-profile` sở hữu toàn bộ `users`**: khoá Tài khoản ở `user-profile` phải thu hồi phiên ở `auth`, còn đăng nhập ở `auth` phải đọc `users`, tạo phụ thuộc vòng. Gỡ vòng thì phải đổi `/auth/refresh` sang so `session_version`, tức đổi hành vi trong một lần tách module.
- **Ba module `auth`, `account`, `profile`**: bị loại vì chủ dự án muốn hai module.
- **Thư mục `shared/` cho route dùng chung**: bị loại; CMS và storefront dùng chung một bộ API, chỉ khác header và token, `presentation/` đã là chỗ cho thành phần HTTP dùng cho cả hai bề mặt.

## Hệ quả

- Hai module cùng ghi một bảng; luật R17 (`npm run conventions:check`) chặn code ngoài hai module này truy cập bảng `users`; ranh giới cột giữa `auth` và `user-profile`, và truy cập qua quan hệ Prisma (`include`, `connect`), vẫn chỉ giữ bằng review.
- `user-profile` đọc `user_roles`/`roles` để trả Vai trò trong response Staff; phần này mất khi Ticket 94 bỏ các bảng Vai trò.
- `RoleSummaryResponseDto` có hai bản cùng tên, cùng hình ở `auth` và `user-profile` (module khác không import DTO của nhau), để OpenAPI vẫn một schema.
- Contract OpenAPI không đổi.

## Trạng thái triển khai

Đã xong: `src/modules/auth/`, `src/modules/user-profile/`, seed Admin, bỏ `src/cli/`. Tài liệu module: [auth.md](../architecture/modules/auth.md), [user-profile.md](../architecture/modules/user-profile.md).
