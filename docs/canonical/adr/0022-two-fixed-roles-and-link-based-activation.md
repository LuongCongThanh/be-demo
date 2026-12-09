---
status: accepted
date: 2026-12-07
implementation: partial
supersedes: [0021]
superseded-by: []
---

# Back-office chỉ có hai Vai trò cố định, và mọi Tài khoản đặt mật khẩu qua link gửi tới email

## Bối cảnh

[ADR 0021](./0021-rbac-permissions-per-route.md) cho Admin tạo Vai trò tuỳ biến, sửa Quyền của Vai trò `Staff` và gán nhiều Vai trò cho một Tài khoản nội bộ. Khi rà lại tài liệu nghiệp vụ auth cùng chủ shop, nhu cầu thật chỉ có hai cấp: một Admin quản lý toàn bộ và các Quản lý shop vận hành hằng ngày. Vai trò tuỳ biến kéo theo màn hình quản lý Vai trò, chốt chặn chống tự leo quyền và test cho một nhu cầu không có.

Cùng lần rà đó, chủ shop chốt thứ tự kích hoạt: xác thực email **trước**, đặt mật khẩu **sau**. Cách cũ có ba vấn đề. Đăng ký nhận mật khẩu ngay, nên phải có luật "đăng nhập Google thì xoá mật khẩu của Tài khoản chưa xác thực" để vá việc người khác đăng ký trước bằng email của mình. Admin tự đặt mật khẩu ban đầu cho Staff, nên biết mật khẩu của người khác. Đăng ký không có bước đồng ý dữ liệu nên chưa đạt CMP-01/02.

## Quyết định

- Back-office có đúng hai Vai trò cố định: **Admin** và **Quản lý shop** (`STAFF`). Mỗi Tài khoản nội bộ có đúng một Vai trò. Không có API hay màn hình tạo, sửa, xoá, gán Vai trò.
- Quyền vẫn là enum trong code và vẫn khai ở từng route bằng `@Authorize(Permission…)`. Quyền của mỗi Vai trò là hằng số trong code: Admin bằng toàn bộ enum, Quản lý shop theo ma trận [business/02 §3.2](../business/02-actors-permissions.md).
- Đúng một Admin, do dev tạo một lần bằng CLI (đã thay bằng seed `npm run db:seed`, [ADR 0023](./0023-split-identity-into-auth-and-user-profile.md)) với hộp thư chung của công ty và nhập mật khẩu ban đầu ngay trong lệnh (ngoại lệ duy nhất của việc đặt mật khẩu qua link: lúc triển khai có thể chưa cấu hình email, và dev đang ở máy). Admin không bị vô hiệu hoá, không đổi email, đổi được mật khẩu trên back-office. Chỉ Admin quản lý Tài khoản nội bộ.
- Mọi Tài khoản có mật khẩu đều đặt mật khẩu qua một link dùng một lần, hạn 24 giờ, gửi tới email: **Link kích hoạt** khi Khách hàng tự đăng ký, **Lời mời** khi Admin mời Quản lý shop (Admin chỉ nhập email). Đặt mật khẩu xong thì email được coi là đã xác thực.
- Bỏ khoá Tài khoản sau nhiều lần đăng nhập sai; chỉ giữ rate limit theo mạng.
- Một bộ API xác thực dùng chung cho storefront và back-office. Lúc đăng nhập (`POST /auth/login`, `POST /auth/google`) client khai bề mặt bằng header `X-Client-Surface`; server từ chối loại Tài khoản sai bề mặt bằng cùng lỗi với sai mật khẩu, không để client tự lọc. Các API khác không đọc header này vì access token đã mang loại Tài khoản.
- Một endpoint đổi mật khẩu cho mọi loại Tài khoản.

## Các phương án đã cân nhắc

- **Giữ RBAC cấu hình được** (ADR 0021): bị loại vì shop chỉ cần hai cấp; chi phí màn hình, chốt chặn chống leo quyền và test không đổi lại được gì.
- **Chuyển giao Admin trên back-office** (Admin chọn một Quản lý shop để nhận Admin): bị loại vì chủ shop muốn Admin là một danh tính cố định; bàn giao bằng cách đổi mật khẩu của hộp thư chung.
- **Mã xác thực 6 chữ số** (cách hiện tại): bị loại vì bước tiếp theo là trang đặt mật khẩu, mở link thì liền mạch hơn nhập mã; link cũng không cần giới hạn số lần đoán.
- **Hai endpoint đăng nhập** (`/auth/login` và `/admin/auth/login`): bị loại vì chủ shop muốn một bộ API dùng chung; chỉ login cần biết bề mặt.
- **Đoán bề mặt từ header `Origin`**: bị loại vì không có `Origin` khi gọi từ server Next.js, Swagger hay test, và không phân biệt được khi hai app chung domain.
- **Bắt buộc `X-Client-Surface` ở mọi API**: bị loại vì sau đăng nhập header không thêm thông tin nào, mà webhook, `/metrics`, Swagger và test phải làm ngoại lệ.
- **Admin đặt mật khẩu ban đầu cho Quản lý shop** (cách hiện tại): bị loại vì Admin biết mật khẩu của người khác.

## Hệ quả

- Gỡ `admin-role.controller.ts`, và gỡ module `roles` và `InternalAccountRoles.vue` ở CMS. Bỏ hẳn ba bảng `roles`, `role_permissions`, `user_roles` (người dùng chốt 2026-12-07): `AccountType` đã phân biệt `STAFF` và `ADMIN`, nên Vai trò của một Tài khoản nội bộ chính là loại Tài khoản của nó.
- User phải lưu được trạng thái Chờ kích hoạt khi chưa có mật khẩu: `password_hash` thành nullable, họ tên của Quản lý shop thành tuỳ chọn.
- Bỏ các cột khoá đăng nhập (`failed_login_count`, `locked_until`, `lock_cycles_24h`…) và luật xoá mật khẩu khi liên kết Google.
- Đăng ký phải lưu bằng chứng đồng ý; đăng nhập Google lần đầu cũng phải hỏi đồng ý.
- Thêm Quyền mới vẫn là thêm giá trị enum và cập nhật hằng số Quyền của Quản lý shop; Admin tự có.
- Cùng lần rà (2026-12-07), chủ shop thêm việc Quản lý shop và Admin khoá được Tài khoản Khách hàng ([business/08](../business/08-customer-account.md), US-1302), dùng chung trạng thái Vô hiệu hoá và luật thu hồi Phiên đăng nhập.

## Trạng thái triển khai

Đã có: hai Vai trò cố định (Ticket 94); link đặt mật khẩu dùng chung (Ticket 96); đăng ký, kích hoạt và quên mật khẩu bằng link, đã gỡ mã 6 chữ số (Ticket 103). Quyền là hằng số trong `src/security/contracts/role-permissions.ts` tính từ `AccountType`, access token không mang Quyền, ba bảng Vai trò và 9 route Vai trò đã gỡ, Admin duy nhất dựa trên `AccountType`.

Mục này chỉ ghi chi tiết phần Vai trò; với các phần khác của quyết định, code chạy theo luồng cũ tới khi Ticket tương ứng xong. Danh sách chỗ khác nhau ở [architecture/modules/auth.md §10](../architecture/modules/auth.md#10-hiện-trạng-triển-khai-as-built). Bổ sung dữ liệu cũ/đồng ý và phát hành phối hợp ở [ADR 0026](./0026-auth-legacy-consent-and-coordinated-release.md). Ticket theo dõi: Backend 94–101, 103, 104 ([supporting/plan/README.md](../../supporting/plan/README.md)), CMS 12–16, Storefront 50, 81, 82.
