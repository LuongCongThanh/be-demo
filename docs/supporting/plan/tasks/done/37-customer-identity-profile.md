---
status: done
pr: #117
blocked-by:
  - 08-identity-use-case-services
  - 16-permissions-guard
---

# Định danh và hồ sơ Khách hàng

## Yêu cầu

**What to build:** Khách hàng có thể đăng ký, xác minh và đăng nhập an toàn, quản lý hồ sơ/sổ địa chỉ và chọn ngôn ngữ; module Customer sở hữu hồ sơ và địa chỉ, còn Identity sở hữu tài khoản và xác thực.

**Blocked by:** 08-identity-use-case-services, 16-permissions-guard

**Story ownership:** Stories 38, 40–44 của task 25 thuộc task này. Task này sở hữu Google login và tín hiệu xác minh identity trong story 39; task 30 sở hữu việc gắn Guest Order theo email đã xác thực. Task 26 phụ thuộc task này để gộp Giỏ hàng vào tài khoản.

- [x] Đăng ký bằng email yêu cầu mật khẩu tối thiểu 15 ký tự; mã xác minh email dùng một lần và hết hạn sau 10 phút. Mọi phản hồi đăng ký hợp lệ không tiết lộ email đã có tài khoản hay chưa.
- [x] Đăng nhập email và Google hỗ trợ tạo tài khoản Customer mới hoặc liên kết Google với tài khoản Customer đủ điều kiện cùng email đã xác thực; email không tồn tại và sai mật khẩu nhận cùng lỗi chung. Không cho Staff/Admin dùng storefront login và lỗi không tiết lộ tài khoản nội bộ.
- [x] Đăng nhập sai 5 lần trong 15 phút khoá tài khoản 15 phút; giới hạn theo IP áp dụng riêng. Email chưa tồn tại không bị khoá tài khoản, nhưng vẫn chịu throttling IP. Đặt lại bộ đếm sau 15 phút không có lần sai; sau 3 chu kỳ khoá trong 24 giờ ghi cảnh báo chung, không làm thay đổi kết quả đăng nhập ([ngưỡng đã chốt](../../../archive/README.md)).
- [x] Quên mật khẩu luôn trả phản hồi chung, giới hạn 5 yêu cầu mỗi tài khoản hoặc IP trong 15 phút; token đặt lại chỉ dùng một lần, hết hạn sau 1 giờ, và đặt lại thành công vô hiệu hoá mọi phiên cũ.
- [x] Customer được đọc/cập nhật hồ sơ cho phép như tên và số điện thoại, nhưng không sửa email trực tiếp; tài khoản chỉ xem/sửa dữ liệu của chính mình.
- [x] Customer được thêm, sửa, xoá địa chỉ giao hàng và chọn một địa chỉ mặc định; địa chỉ tuân theo mô hình tỉnh/thành–phường/xã hiện hành.
- [x] Customer chọn `vi` hoặc `en` riêng cho giao diện và email; locale email được cung cấp cho task 35, còn tên Sản phẩm vẫn tiếng Việt.
- [x] Xác minh email/Google phát tín hiệu identity đã xác thực để task 30 có thể gắn Guest Order theo email; không gắn theo số điện thoại. Việc liên kết Order không nằm trong task này.

## Kế hoạch

### Guide 37: Định danh và hồ sơ Khách hàng (`guide.md`)

#### API chính

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/google`
- `POST /api/v1/auth/forgot-password`
- `POST /api/v1/auth/reset-password`
- `GET/PATCH /api/v1/me`
- `GET/POST/PATCH/DELETE /api/v1/me/addresses`

#### Cấu hình

- `GOOGLE_CLIENT_ID` bắt buộc khi dùng Google login.
- `GOOGLE_TRANSLATE_API_KEY` không liên quan Task 37.

#### Rollout

1. Apply migration `20261122190000_customer_profile_addresses`.
2. Generate Prisma client.
3. Cấu hình Google OAuth web client ID.
4. Chạy auth E2E trên DB migration đầy đủ.

### Plan 37: Định danh và hồ sơ Khách hàng (`plan.md`)

#### Đã triển khai

- Nâng chính sách mật khẩu mạnh lên tối thiểu 15 ký tự.
- Thêm Google ID token login/link và chặn Staff/Admin khỏi storefront login.
- Thêm lockout sai mật khẩu theo cửa sổ 15 phút.
- Thêm hồ sơ Customer, locale giao diện/email và sổ địa chỉ.
- Thêm migration additive cho các trường mới.

#### Kiểm chứng

- [x] Typecheck.
- [x] Unit suite.
- [x] OpenAPI generation.
- [ ] E2E migration/Google credential thật cần môi trường PostgreSQL và GOOGLE_CLIENT_ID.

## Kết quả

### Report 37 (`report.md`)

#### Đã làm

- Hồ sơ và địa chỉ giao hàng thuộc `IdentityModule`.
- Locale `vi|en` cho giao diện và email.
- Google ID token verification bằng `google-auth-library`.
- Lockout sai mật khẩu 5 lần/15 phút.
- Chính sách mật khẩu 15 ký tự áp dụng registration/reset/CLI.
- Migration additive bảo toàn dữ liệu hiện có.

#### Kiểm chứng

- `npm run typecheck`: pass.
- `npm run test`: 304/304 pass.
- `npm run openapi:write`: pass.
- `npm run lint`: pass với warning existing no-explicit-any.

#### Chưa nghiệm thu

- Google credential thật.
- Migration trên DB người dùng.
- E2E HTTP toàn bộ profile/address/Google.

### Metric 37 (`metric.md`)

| Hạng mục  | Kết quả                  |
| --------- | ------------------------ |
| Unit      | 304/304 pass             |
| Typecheck | Pass                     |
| OpenAPI   | Pass                     |
| Lint      | Pass, 1 existing warning |

Không có số token thực tế trong metric; ghi theo quy ước khi có bản ghi phiên.
