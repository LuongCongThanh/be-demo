# Module `user-profile`

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../../README.md#trạng-thái-tài-liệu)). Bảng: [`../11-database.md`](../11-database.md). Ranh giới: [`../01-system.md`](../01-system.md). Nguồn nghiệp vụ: [business/07](../../business/07-identity-access.md), [business/08](../../business/08-customer-account.md), [business/03](../../business/03-user-stories.md) US-505, US-506, US-1001, US-1301, US-1302. Tách từ module `identity` cũ cùng với [`auth`](./auth.md): [ADR 0023](../../adr/0023-split-identity-into-auth-and-user-profile.md).

> **Phân biệt thiết kế mục tiêu và hiện trạng:** §§1–5 ghi thiết kế mục tiêu theo [ADR 0022](../../adr/0022-two-fixed-roles-and-link-based-activation.md); §6 ghi chỗ code hiện tại còn khác.

## 1. Trách nhiệm (thiết kế mục tiêu)

- CRUD thông tin cá nhân của Tài khoản: Hồ sơ của chính người đang đăng nhập (`/me`), sổ địa chỉ của Khách hàng (`/me/addresses`), Admin quản lý Tài khoản Quản lý shop (`/admin/staff/*`), Quản lý shop và Admin xem và khoá Tài khoản Khách hàng (`/admin/customers/*`).
- Sở hữu: các cột hồ sơ của `users` (họ tên, số điện thoại, `interface_locale`, `email_locale`) và bảng `customer_addresses`.
- Không sở hữu: email, mật khẩu, Trạng thái Tài khoản, `session_version`, Vai trò, Phiên đăng nhập, Lời mời. Mọi thay đổi những thứ đó đi qua `AuthService` của [`auth`](./auth.md). Phụ thuộc chỉ một chiều `user-profile → auth`.
- Đọc cột của `auth` trong `users` (email, Trạng thái, Vai trò) để hiển thị, không ghi.

## 2. Mô hình (thiết kế mục tiêu)

Chi tiết cột: [`../11-database.md` §4.1](../11-database.md#41-identity).

- `users` — chỉ cột hồ sơ nêu ở §1
- `customer_addresses` — sổ địa chỉ giao hàng của Khách hàng

## 3. Interface cho module khác

Không export service nào. `user-profile` gọi `AuthService` của `auth`; không module nào gọi `user-profile`.

## 4. API (thiết kế mục tiêu)

Mọi path có tiền tố `/api/v1`. **13 API**: 2 dùng chung, 7 chỉ Admin, 4 cho Quản lý shop và Admin. Cùng với 10 API của [auth.md §4](./auth.md#4-api-thiết-kế-mục-tiêu) là đủ 23 API của bộ Tài khoản.

### 4.1. Header `X-Client-Surface`

Không route nào ở đây đọc header này ([auth.md §4.1](./auth.md#41-header-x-client-surface)).

### 4.2. Dùng chung mọi loại Tài khoản (2)

| Method  | Path  | Auth      | Use-case        | Ghi chú                                                                                                                              |
| ------- | ----- | --------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`   | `/me` | Đăng nhập | —               | Tài khoản đang đăng nhập; Tài khoản nội bộ thêm Vai trò/Quyền tính từ hằng số theo AccountType (94/100), không đọc claim permissions |
| `PATCH` | `/me` | Đăng nhập | US-506, US-1204 | Họ tên. Khách hàng có thêm số điện thoại và ngôn ngữ. Không sửa email                                                                |

Đổi mật khẩu khi đang đăng nhập (`PUT /me/password`) là của `auth` ([auth.md §4.2](./auth.md#42-dùng-chung-mọi-loại-tài-khoản-7)). Controller của route dùng chung nằm ở `api/controllers/`.

### 4.3. Chỉ storefront

`/me/addresses` (4 route, chỉ Khách hàng): liệt kê, tạo, sửa, xoá địa chỉ giao hàng; đặt `isDefault` thì bỏ mặc định của địa chỉ khác trong cùng giao dịch. Tạo và sửa kiểm mã tỉnh, mã phường qua `FulfillmentService.assertDeliveryArea` (BR-ORD-04): sai → 400 `invalid_province` hoặc `invalid_ward`.

### 4.4. Chỉ back-office, chỉ Admin (7)

URL dùng tên trong code `staff`; nhãn "Quản lý shop" chỉ ở giao diện. Mời, gửi lại Lời mời, khoá và mở đều gọi `AuthService`; `user-profile` ghi audit của thao tác.

| Method  | Path                           | Use-case    | Ghi chú                                                                                                                                                       |
| ------- | ------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/admin/staff`                 | US-1001 AC3 | Kèm trạng thái Tài khoản và trạng thái Lời mời; chưa có họ tên thì client hiện email                                                                          |
| `GET`   | `/admin/staff/:id`             | US-1001     |                                                                                                                                                               |
| `POST`  | `/admin/staff`                 | US-1001 AC1 | Mời. Body chỉ `{ email }`. Email đã dùng thì `409`                                                                                                            |
| `POST`  | `/admin/staff/:id/invitations` | US-1001 AC4 | Gửi lại Lời mời; Lời mời cũ hết hiệu lực                                                                                                                      |
| `PATCH` | `/admin/staff/:id`             | US-1001 AC5 | `{ fullName?, email? }`. Đổi email: trong một transaction xoá hash mật khẩu, tăng `session_version`, thu hồi refresh token, về Chờ kích hoạt, gửi Lời mời mới |
| `POST`  | `/admin/staff/:id/disable`     | US-1001 AC6 | Thu hồi mọi phiên ngay                                                                                                                                        |
| `POST`  | `/admin/staff/:id/enable`      | US-1001 AC6 | Đã có mật khẩu thì về Hoạt động; chưa có thì về Chờ kích hoạt                                                                                                 |

### 4.5. Gỡ bỏ so với code hiện tại (Breaking Change)

`GET /auth/me` của `auth` đã được thay bằng `GET /me` ở đây (Ticket 100) ([auth.md §4.5](./auth.md#45-gỡ-bỏ-so-với-code-hiện-tại-breaking-change)).

### 4.6. Back-office, Quản lý shop và Admin: Khách hàng (4)

Use-case ở [business/08](../../business/08-customer-account.md), US-1301 và US-1302. Thêm route, không phải Breaking Change.

| Method | Path                           | Use-case    | Ghi chú                                                                                                                                                                       |
| ------ | ------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/admin/customers`             | US-1301 AC1 | Phân trang; `q` tìm theo email hoặc số điện thoại; lọc `status`. Tìm theo số điện thoại thì ghi lịch sử truy cập `SEARCH_BY_PHONE` (CMP-07, Ticket 116); theo email thì không |
| `GET`  | `/admin/customers/:id`         | US-1301 AC2 | Hồ sơ, Trạng thái, cách đăng nhập, đơn đã gắn, lý do khoá gần nhất. Không trả sổ địa chỉ. Ghi lịch sử truy cập `VIEW_CUSTOMER` (CMP-07, Ticket 116)                           |
| `POST` | `/admin/customers/:id/disable` | US-1302 AC1 | Body `{ reason }` bắt buộc. Một transaction: Vô hiệu hoá, `session_version += 1`, thu hồi refresh token và token email còn hạn (qua `AuthService`), audit                     |
| `POST` | `/admin/customers/:id/enable`  | US-1302 AC5 | Có mật khẩu hoặc `google_subject` thì về Hoạt động, không thì về Chờ kích hoạt. Audit cùng giao dịch                                                                          |

Tài khoản Đã ẩn danh: `disable` và `enable` trả `409`. `:id` không phải Khách hàng: `404`.

## 5. Luồng mục tiêu

### 5.1. Khoá Tài khoản Quản lý shop

Trong một giao dịch: `user-profile` khoá dòng `users` (`findStaff` với `lockForUpdate`), gọi `AuthService.disableAccount` (chặn Admin, đặt `DISABLED`, tăng `session_version`, thu hồi refresh token và token email còn dùng được, ghi một Lần khoá) hoặc `AuthService.enableAccount`, đọc lại Tài khoản rồi ghi audit `staff.disable`/`staff.enable`. Đã ở trạng thái đích thì không làm gì, không ghi Lần khoá hay audit.

Thiết kế đích bổ sung theo rà soát 2026-12-09: thao tác Staff/Khách hàng gọi Auth và ghi audit trong cùng transaction của `user-profile`; gửi thư sau commit. Chưa có Lời mời trong lịch sử Staff cũ thì trả null, không tạo lịch sử giả. `hasPassword` chỉ phản ánh hash được lưu, có giới hạn Google cũ theo Ticket 104. Đổi mật khẩu ở 100 thu hồi mọi token cũ rồi cấp cặp mới cho trình duyệt gọi, không cần nhận refresh cookie ở `/me/password` (ADR 0026).

## 6. Hiện trạng triển khai (as-built)

Code nằm ở `src/modules/user-profile/` (tên thư mục theo ADR 0024). Chỗ còn khác thiết kế mục tiêu:

- `GET`/`PATCH /me` cho mọi loại Tài khoản (`api/controllers/me.controller.ts`, `services/my-account.service.ts`, Ticket 100). Mọi loại có `id`, `email`, `fullName`, `accountType`; Khách hàng thêm `phone`, `interfaceLocale`, `emailLocale`, `hasPassword`, `googleLinked` (đọc qua `AuthService.signInMethodsOf`); Tài khoản nội bộ thêm `role` và `permissions` (`permissionsOf`, sắp xếp). `PATCH /me`: mọi loại sửa `fullName`; Tài khoản nội bộ gửi `phone`/`interfaceLocale`/`emailLocale` → `400`, không đổi gì; `email` hay trường lạ → `400` từ `ValidationPipe`.
- CRUD `/me/addresses` chỉ `CUSTOMER` (`storefront/controllers/me-addresses.controller.ts`; `operationId` giữ tên `MeController_*` cũ). Địa chỉ không thuộc người gọi → 404.
- `/admin/staff` chạy theo §4.4 ([Ticket 97](../../../supporting/plan/tasks/done/97-staff-invitations.md)), chia ba service ở `services/`: `StaffAccountService` (đọc, `PATCH`), `StaffInvitationService` (mời, gửi lại), `StaffStatusService` (khoá, mở). Mỗi thao tác ghi mở một giao dịch, khoá dòng Staff, gọi `AuthService`, ghi audit (`staff.invite`, `staff.invitation.resend`, `staff.update`, `staff.disable`, `staff.enable`) trong cùng giao dịch; lỗi audit rollback cả thay đổi. Thư Lời mời (tiếng Việt, link `{CMS_URL}/set-password?token=…`) gửi sau commit, lỗi gửi chỉ log. Trạng thái Lời mời (`invitationStatus` `PENDING`/`ACCEPTED`/`EXPIRED`, `invitationExpiresAt`) suy ra từ token `INVITATION` mới nhất; Staff cũ chưa có token trả null. `fullName` null được. Đổi email Staff đang `DISABLED` giữ `DISABLED` (xoá mật khẩu, thu hồi phiên và link, không gửi Lời mời); Admin bật lại (→ `PENDING`) rồi gửi lại Lời mời. Bật lại không tự gửi Lời mời. Mọi truy vấn `/admin/staff` lọc `role: STAFF`, nên `:id` của Admin/Khách hàng → 404. Response trả `role: "STAFF"` (Vai trò cố định), không còn danh sách Vai trò tuỳ biến; `user-profile` không đọc bảng Vai trò nào ([Ticket 94](../../../supporting/plan/tasks/done/94-two-fixed-roles.md)).
- `/admin/customers` chạy theo §4.6 ([Ticket 101](../../../supporting/plan/tasks/done/101-back-office-customers.md)): `GET` danh sách (`q` số/`+`/khoảng trắng/`-` → SĐT chứa, còn lại → email chứa không phân biệt hoa thường; `status`; mới nhất trước), `GET :id` (thêm `hasPassword`, `googleLinked`, `lastDisablement` đọc qua `AuthService`), `POST :id/disable` (`reason` bắt buộc, ≤ 500) và `POST :id/enable`, cả hai trả chi tiết. `CustomerAccountService` mở giao dịch, khoá dòng `CUSTOMER`, gọi `AuthService`, ghi audit `customer.disable`/`customer.enable` cùng giao dịch. Khác Staff: sai trạng thái nguồn (khoá khi `DISABLED`, mở khi không phải `DISABLED`) → `409`. Tìm theo SĐT và xem chi tiết gọi port `PersonalDataAccessLog`; adapter `RecordedPersonalDataAccessLog` ghi `data_access_logs` qua Port `DataAccessLog` dùng chung (Ticket 116). Khoá/mở khoá trả chi tiết mà không ghi.
