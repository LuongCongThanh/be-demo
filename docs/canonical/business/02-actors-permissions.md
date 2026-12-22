# 02. Vai trò người dùng và phân quyền

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Thuật ngữ dùng theo [GLOSSARY.md](../../../GLOSSARY.md).

## 1. Các vai trò

| Vai trò      | Mã (code)  | Mô tả                                                                                                                                                    | Kênh sử dụng |
| ------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Khách hàng   | `CUSTOMER` | Người mua có Tài khoản. Chỉ Khách hàng Hoạt động đang đăng nhập mới có Giỏ hàng và đặt đơn ([ADR 0027](../adr/0027-customer-account-required-to-buy.md)) | Storefront   |
| Quản lý shop | `STAFF`    | Người của doanh nghiệp, vận hành shop hằng ngày                                                                                                          | Back-office  |
| Admin        | `ADMIN`    | Người của doanh nghiệp, quản lý toàn bộ: cấu hình, hàng hoá, Voucher và Quản lý shop                                                                     | Back-office  |

Các quy tắc chung:

- Back-office có đúng **hai Vai trò cố định**: Admin và Quản lý shop. Mỗi Tài khoản nội bộ có đúng một Vai trò. Không ai tạo, sửa hay xoá Vai trò; Quyền của mỗi Vai trò theo ma trận ở mục 3.2. Admin có mọi quyền của Quản lý shop.
- Hệ thống luôn có **đúng một Admin**. Dev tạo Admin một lần khi triển khai, bằng seed `npm run db:seed`, với một **hộp thư chung của công ty** (ví dụ `admin@<tên-shop>`) và mật khẩu ban đầu khai trong biến môi trường `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`. Đây là ngoại lệ duy nhất của quy tắc "đặt mật khẩu qua link gửi tới email" (BR-AUTH-02). Không tạo được Admin thứ hai, trên back-office hay bằng seed. Riêng môi trường dev, seed đổi Admin sẵn có sang email và mật khẩu dev dùng chung ([ADR 0031](../adr/0031-dev-seed-moves-admin-to-bootstrap-email.md)).
- Admin không bị vô hiệu hoá và không đổi được email. Admin đổi được họ tên và mật khẩu của mình (US-1204); quên mật khẩu thì dùng luồng quên mật khẩu chung (US-1203). Đổi người phụ trách Admin: người cũ bàn giao thông tin đăng nhập, người mới đổi mật khẩu ngay.
- Quản lý shop có Tài khoản nhờ **Lời mời** của Admin (US-1001). Chỉ Admin quản lý Tài khoản nội bộ.
- Mỗi email chỉ thuộc **một** Tài khoản, dù là Khách hàng, Quản lý shop hay Admin. Email của một Tài khoản Đã ẩn danh không bao giờ dùng lại được để đăng ký (BR-AUTH-09).
- Quản lý shop và Admin khoá được Tài khoản Khách hàng (Vô hiệu hoá) khi cần, ví dụ người mua bom hàng. Khoá chặn đăng nhập, nên người đó không mua được bằng Tài khoản này; họ vẫn đăng ký được Tài khoản mới bằng email khác. Chặn theo số điện thoại (danh sách đen) không thuộc MVP. Quản lý Tài khoản Khách hàng ở back-office: [08-customer-account.md](./08-customer-account.md).
- Mỗi bề mặt chỉ nhận đúng loại Tài khoản của nó. Tài khoản nội bộ không đăng nhập storefront được, kể cả bằng Google; Tài khoản Khách hàng không đăng nhập back-office được. Cả hai trường hợp báo lỗi chung như sai mật khẩu. Người nội bộ muốn mua hàng thì đăng ký một Tài khoản Khách hàng riêng bằng **email khác**.
- Kế toán **không** phải vai trò của hệ thống ở MVP: Admin xuất danh sách đơn đã thu tiền (US-1003) rồi gửi cho kế toán.

Luồng đăng ký, kích hoạt, mời, đăng nhập và sơ đồ use-case: [07-identity-access.md](./07-identity-access.md). Quy tắc chung về xác thực: [BR-AUTH](./04-business-rules.md#12-xác-thực-và-phiên-đăng-nhập).

## 2. Người chưa đăng nhập

- Người chưa đăng nhập storefront chỉ xem, tìm và lọc Sản phẩm. Muốn thêm vào Giỏ hàng hay đặt hàng thì phải đăng nhập, hoặc đăng ký rồi kích hoạt Tài khoản trước (BR-CRT-01, BR-ORD-12).
- Mua hàng không cần Tài khoản đã bị bỏ ([ADR 0027](../adr/0027-customer-account-required-to-buy.md)): không có Giỏ hàng vãng lai, Gộp giỏ, tra cứu đơn bằng Mã đơn + số điện thoại, hay gắn đơn theo email.
- Mỗi Đơn hàng thuộc đúng một Tài khoản Khách hàng, là Tài khoản đã đặt đơn. Khách hàng xem và huỷ đơn của mình khi đăng nhập.

## 3. Ma trận phân quyền

Ký hiệu: ✅ được phép · ⚠️ được phép có điều kiện (xem ghi chú) · — không được phép

### 3.1. Storefront

Cột Khách hàng là Khách hàng Hoạt động đang đăng nhập.

| Hành động                                   | Người chưa đăng nhập | Khách hàng |
| ------------------------------------------- | -------------------- | ---------- |
| Xem, tìm kiếm, lọc Sản phẩm                 | ✅                   | ✅         |
| Thêm, sửa, xoá Giỏ hàng                     | —                    | ✅         |
| Đặt hàng                                    | —                    | ✅         |
| Áp Voucher                                  | —                    | ✅         |
| Xem chi tiết đơn của mình                   | —                    | ✅         |
| Tự huỷ đơn                                  | —                    | ⚠️ (1)     |
| Lưu sổ địa chỉ                              | —                    | ✅         |
| Xem lịch sử đơn                             | —                    | ✅         |
| Đổi mật khẩu, cập nhật hồ sơ, chọn ngôn ngữ | —                    | ⚠️ (2)     |
| Yêu cầu xoá hoặc ẩn danh dữ liệu cá nhân    | ⚠️ (3)               | ✅         |

1. Chỉ khi đơn còn ở trạng thái **trước Đang đóng gói** (xem [05-order-lifecycle.md](./05-order-lifecycle.md)).
2. Hồ sơ gồm họ tên, số điện thoại và ngôn ngữ. MVP không cho Khách hàng tự đổi email.
3. Chỉ chủ Tài khoản Chờ kích hoạt hoặc Vô hiệu hoá, gửi qua kênh hỗ trợ; Quản lý shop xác minh danh tính rồi xử lý (US-1101 AC1).

### 3.2. Back-office

| Hành động                                                                                                                    | Quản lý shop | Admin |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------ | ----- |
| Đăng nhập, đăng xuất, đổi họ tên và mật khẩu của chính mình                                                                  | ✅           | ✅    |
| Xem danh sách và chi tiết Đơn hàng                                                                                           | ✅           | ✅    |
| Xác nhận đơn, chuyển Đang đóng gói, bàn giao vận chuyển                                                                      | ✅           | ✅    |
| Huỷ đơn ở Chờ xác nhận, Đã xác nhận, Đang đóng gói (T7, T9) hoặc Đang giao khi Vận đơn gặp sự cố (T14); bắt buộc nhập lý do  | ✅           | ✅    |
| Sửa họ tên, số điện thoại, địa chỉ chi tiết của đơn trước Bàn giao (BR-ORD-10)                                               | ✅           | ✅    |
| Xem và gỡ Cờ cần xử lý trên Đơn hàng                                                                                         | ✅           | ✅    |
| Ghi nhận Hoàn tiền thủ công                                                                                                  | ✅           | ✅    |
| Ghi nhận và xử lý Đổi trả (nhận hàng, Chấp nhận theo từng dòng, Từ chối)                                                     | ✅           | ✅    |
| Nhập kho, điều chỉnh Tồn kho (có ghi lý do)                                                                                  | ✅           | ✅    |
| Kiểm kê                                                                                                                      | ✅           | ✅    |
| Xem danh sách và chi tiết Khách hàng (US-1301, Quyền `ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW`)                                 | ✅           | ✅    |
| Khoá và mở khoá Tài khoản Khách hàng, bắt buộc nhập lý do khi khoá (US-1302, Quyền `ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE`) | ✅           | ✅    |
| Xử lý yêu cầu xoá hoặc ẩn danh dữ liệu                                                                                       | ✅           | ✅    |
| Tạo, sửa, ẩn Sản phẩm và Biến thể                                                                                            | —            | ✅    |
| Quản lý danh sách size và bảng màu                                                                                           | —            | ✅    |
| Đặt giá bán và Giá khuyến mãi                                                                                                | —            | ✅    |
| Tạo, sửa, vô hiệu Voucher                                                                                                    | —            | ✅    |
| Mời, gửi lại Lời mời, sửa họ tên và email, vô hiệu hoá và bật lại Tài khoản Quản lý shop                                     | —            | ✅    |
| Cấu hình vận hành: Phí ship dự phòng, Ngưỡng miễn phí ship, Hạn mức COD (thời gian Giữ hàng là cố định, không cấu hình)      | —            | ✅    |
| Sửa ánh xạ phường/xã sang GHN                                                                                                | —            | ✅    |
| Xem lịch sử truy cập dữ liệu cá nhân (US-1102, CMP-07, Quyền `ADMINISTRATION_DATA_ACCESS_LOG_VIEW`)                          | —            | ✅    |
| Xem báo cáo Doanh thu, xuất danh sách đơn đã thu tiền cho kế toán                                                            | —            | ✅    |

## 4. Quy tắc kiểm soát

- Mọi thao tác ghi trên back-office được **ghi lịch sử**: ai làm, lúc nào, giá trị trước và sau.
- Mọi lượt Quản lý shop hoặc Admin mở chi tiết Khách hàng, mở chi tiết Đơn hàng hoặc tìm theo số điện thoại được **ghi lịch sử truy cập**: ai, lúc nào, dữ liệu của ai; mở danh sách thì không (CMP-07).
- Điều chỉnh Tồn kho thủ công bắt buộc nhập lý do (ví dụ: kiểm kê, hàng lỗi, hàng mẫu).
- Quản lý shop huỷ đơn (T7, T9, T14) luôn bắt buộc nhập lý do. Người mua tự huỷ (T5, T7) thì không cần.
- Khoá Tài khoản Khách hàng bắt buộc nhập lý do. Mở khoá thì không cần.
- Tài khoản Quản lý shop hoặc Khách hàng bị vô hiệu hoá, Tài khoản Quản lý shop bị Admin đổi email, hoặc Tài khoản bị ẩn danh, thì mọi Phiên đăng nhập của tài khoản đó mất hiệu lực ngay (BR-AUTH-06).
