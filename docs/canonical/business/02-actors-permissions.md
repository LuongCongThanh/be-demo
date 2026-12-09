# 02. Vai trò người dùng và phân quyền

> Trạng thái: **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Thuật ngữ dùng theo [GLOSSARY.md](../../../GLOSSARY.md).

## 1. Các vai trò

| Vai trò        | Mã (code)  | Mô tả                                                                                       | Kênh sử dụng |
| -------------- | ---------- | ------------------------------------------------------------------------------------------- | ------------ |
| Khách vãng lai | `GUEST`    | Người mua không có Tài khoản, được nhận diện bằng số điện thoại khi đặt hàng và tra cứu đơn | Storefront   |
| Khách hàng     | `CUSTOMER` | Người mua có Tài khoản                                                                      | Storefront   |
| Quản lý shop   | `STAFF`    | Người của doanh nghiệp, vận hành shop hằng ngày                                             | Back-office  |
| Admin          | `ADMIN`    | Người của doanh nghiệp, quản lý toàn bộ: cấu hình, hàng hoá, Voucher và Quản lý shop        | Back-office  |

Các quy tắc chung:

- Back-office có đúng **hai Vai trò cố định**: Admin và Quản lý shop. Mỗi Tài khoản nội bộ có đúng một Vai trò. Không ai tạo, sửa hay xoá Vai trò; Quyền của mỗi Vai trò theo ma trận ở mục 3.2. Admin có mọi quyền của Quản lý shop.
- Hệ thống luôn có **đúng một Admin**. Dev tạo Admin một lần khi triển khai, bằng seed `npm run db:seed`, với một **hộp thư chung của công ty** (ví dụ `admin@<tên-shop>`) và mật khẩu ban đầu khai trong biến môi trường `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`. Đây là ngoại lệ duy nhất của quy tắc "đặt mật khẩu qua link gửi tới email" (BR-AUTH-02). Không tạo được Admin thứ hai, trên back-office hay bằng seed.
- Admin không bị vô hiệu hoá và không đổi được email. Admin đổi được họ tên và mật khẩu của mình (US-1204); quên mật khẩu thì dùng luồng quên mật khẩu chung (US-1203). Đổi người phụ trách Admin: người cũ bàn giao thông tin đăng nhập, người mới đổi mật khẩu ngay.
- Quản lý shop có Tài khoản nhờ **Lời mời** của Admin (US-1001). Chỉ Admin quản lý Tài khoản nội bộ.
- Mỗi email chỉ thuộc **một** Tài khoản, dù là Khách hàng, Quản lý shop hay Admin. Email của một Tài khoản Đã ẩn danh không bao giờ dùng lại được để đăng ký (BR-AUTH-09).
- Quản lý shop và Admin khoá được Tài khoản Khách hàng (Vô hiệu hoá) khi cần, ví dụ người mua bom hàng. Khoá chỉ chặn đăng nhập; người đó vẫn đặt hàng như Khách vãng lai được. Chặn theo số điện thoại (danh sách đen) không thuộc MVP. Quản lý Tài khoản Khách hàng ở back-office: [08-customer-account.md](./08-customer-account.md).
- Mỗi bề mặt chỉ nhận đúng loại Tài khoản của nó. Tài khoản nội bộ không đăng nhập storefront được, kể cả bằng Google; Tài khoản Khách hàng không đăng nhập back-office được. Cả hai trường hợp báo lỗi chung như sai mật khẩu. Người nội bộ muốn mua hàng thì đăng ký một Tài khoản Khách hàng riêng bằng **email khác**.
- Kế toán **không** phải vai trò của hệ thống ở MVP: Admin xuất danh sách đơn đã thu tiền (US-1003) rồi gửi cho kế toán.

Luồng đăng ký, kích hoạt, mời, đăng nhập và sơ đồ use-case: [07-identity-access.md](./07-identity-access.md). Quy tắc chung về xác thực: [BR-AUTH](./04-business-rules.md#12-xác-thực-và-phiên-đăng-nhập).

## 2. Nhận diện Khách vãng lai

- Khách vãng lai có Giỏ hàng gắn với trình duyệt (cookie), hết hạn sau 30 ngày không hoạt động.
- Khi đặt hàng, Khách vãng lai bắt buộc nhập **họ tên, số điện thoại, địa chỉ giao hàng**. Email là tuỳ chọn; có email thì nhận email thông báo.
- Ngay sau khi đặt hàng, Khách vãng lai được xem, thanh toán và huỷ đơn vừa đặt trong **30 phút** mà không phải tra cứu lại.
- Sau đó, tra cứu đơn bằng **Mã đơn + số điện thoại đặt hàng**. Hai thông tin phải khớp nhau. Mỗi lần tra cứu đúng cho phép thao tác với đơn đó trong 30 phút.
- Nếu sau đó Khách vãng lai đăng ký Tài khoản bằng **cùng email** đã dùng khi đặt hàng, các đơn cũ có email đó được gắn vào Tài khoản mới, nhưng **chỉ sau khi email đã được xác thực** (kể cả xác thực qua đăng nhập Google). Đơn đặt như Khách vãng lai bằng email của một Tài khoản đã xác thực thì được gắn ngay lúc đặt (BR-ORD-08). Không gắn theo số điện thoại, vì số điện thoại không được xác thực.

## 3. Ma trận phân quyền

Ký hiệu: ✅ được phép · ⚠️ được phép có điều kiện (xem ghi chú) · — không được phép

### 3.1. Storefront

| Hành động                                   | Guest     | Customer |
| ------------------------------------------- | --------- | -------- |
| Xem, tìm kiếm, lọc Sản phẩm                 | ✅        | ✅       |
| Thêm, sửa, xoá Giỏ hàng                     | ✅        | ✅       |
| Đặt hàng                                    | ✅        | ✅       |
| Áp Voucher                                  | ✅        | ✅       |
| Xem chi tiết đơn của mình                   | ⚠️ (1)    | ✅       |
| Tự huỷ đơn                                  | ⚠️ (1)(2) | ⚠️ (2)   |
| Lưu sổ địa chỉ                              | —         | ✅       |
| Xem lịch sử đơn                             | —         | ✅       |
| Đổi mật khẩu, cập nhật hồ sơ, chọn ngôn ngữ | —         | ⚠️ (4)   |
| Yêu cầu xoá hoặc ẩn danh dữ liệu cá nhân    | ⚠️ (3)    | ✅       |

1. Ngay sau khi đặt đơn, hoặc sau khi tra cứu đúng Mã đơn và số điện thoại; có hiệu lực 30 phút (mục 2).
2. Chỉ khi đơn còn ở trạng thái **trước Đang đóng gói** (xem [05-order-lifecycle.md](./05-order-lifecycle.md)).
3. Gửi yêu cầu qua kênh hỗ trợ, Staff xác minh danh tính rồi xử lý.
4. Hồ sơ gồm họ tên, số điện thoại và ngôn ngữ. MVP không cho Khách hàng tự đổi email.

### 3.2. Back-office

| Hành động                                                                                                               | Quản lý shop | Admin |
| ----------------------------------------------------------------------------------------------------------------------- | ------------ | ----- |
| Đăng nhập, đăng xuất, đổi họ tên và mật khẩu của chính mình                                                             | ✅           | ✅    |
| Xem danh sách và chi tiết Đơn hàng                                                                                      | ✅           | ✅    |
| Xác nhận đơn, chuyển Đang đóng gói, bàn giao vận chuyển                                                                 | ✅           | ✅    |
| Huỷ đơn (mọi trạng thái được phép huỷ, bắt buộc nhập lý do)                                                             | ✅           | ✅    |
| Sửa họ tên, số điện thoại, địa chỉ chi tiết của đơn trước Bàn giao (BR-ORD-10)                                          | ✅           | ✅    |
| Xem và gỡ Cờ cần xử lý trên Đơn hàng                                                                                    | ✅           | ✅    |
| Ghi nhận Hoàn tiền thủ công                                                                                             | ✅           | ✅    |
| Ghi nhận và xử lý Đổi trả (nhận hàng, Chấp nhận theo từng dòng, Từ chối)                                                | ✅           | ✅    |
| Nhập kho, điều chỉnh Tồn kho (có ghi lý do)                                                                             | ✅           | ✅    |
| Kiểm kê                                                                                                                 | ✅           | ✅    |
| Xem danh sách và chi tiết Khách hàng (US-1301)                                                                          | ✅           | ✅    |
| Khoá và mở khoá Tài khoản Khách hàng, bắt buộc nhập lý do khi khoá (US-1302)                                            | ✅           | ✅    |
| Xử lý yêu cầu xoá hoặc ẩn danh dữ liệu                                                                                  | ✅           | ✅    |
| Tạo, sửa, ẩn Sản phẩm và Biến thể                                                                                       | —            | ✅    |
| Quản lý danh sách size và bảng màu                                                                                      | —            | ✅    |
| Đặt giá bán và Giá khuyến mãi                                                                                           | —            | ✅    |
| Tạo, sửa, vô hiệu Voucher                                                                                               | —            | ✅    |
| Mời, gửi lại Lời mời, sửa họ tên và email, vô hiệu hoá và bật lại Tài khoản Quản lý shop                                | —            | ✅    |
| Cấu hình vận hành: Phí ship dự phòng, Ngưỡng miễn phí ship, Hạn mức COD (thời gian Giữ hàng là cố định, không cấu hình) | —            | ✅    |
| Sửa ánh xạ phường/xã sang GHN                                                                                           | —            | ✅    |
| Xem báo cáo Doanh thu, xuất danh sách đơn đã thu tiền cho kế toán                                                       | —            | ✅    |

## 4. Quy tắc kiểm soát

- Mọi thao tác ghi trên back-office được **ghi lịch sử**: ai làm, lúc nào, giá trị trước và sau.
- Điều chỉnh Tồn kho thủ công bắt buộc nhập lý do (ví dụ: kiểm kê, hàng lỗi, hàng mẫu).
- Staff huỷ đơn ở bất kỳ trạng thái nào cũng bắt buộc nhập lý do. Người mua tự huỷ thì không cần.
- Khoá Tài khoản Khách hàng bắt buộc nhập lý do. Mở khoá thì không cần.
- Tài khoản Quản lý shop hoặc Khách hàng bị vô hiệu hoá, Tài khoản Quản lý shop bị Admin đổi email, hoặc Tài khoản bị ẩn danh, thì mọi Phiên đăng nhập của tài khoản đó mất hiệu lực ngay (BR-AUTH-06).
