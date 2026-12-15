# Snapshot: docs/canonical/business/02-actors-permissions.md (§3.2 rows, rules)
### 3.2. Back-office

| Hành động                                                                                                                   | Quản lý shop | Admin |
| --------------------------------------------------------------------------------------------------------------------------- | ------------ | ----- |
| Đăng nhập, đăng xuất, đổi họ tên và mật khẩu của chính mình                                                                 | ✅           | ✅    |
| Xem danh sách và chi tiết Đơn hàng                                                                                          | ✅           | ✅    |
| Xác nhận đơn, chuyển Đang đóng gói, bàn giao vận chuyển                                                                     | ✅           | ✅    |
| Huỷ đơn ở Chờ xác nhận, Đã xác nhận, Đang đóng gói (T7, T9) hoặc Đang giao khi Vận đơn gặp sự cố (T14); bắt buộc nhập lý do | ✅           | ✅    |
| Sửa họ tên, số điện thoại, địa chỉ chi tiết của đơn trước Bàn giao (BR-ORD-10)                                              | ✅           | ✅    |
| Xem và gỡ Cờ cần xử lý trên Đơn hàng                                                                                        | ✅           | ✅    |
| Ghi nhận Hoàn tiền thủ công                                                                                                 | ✅           | ✅    |
| Ghi nhận và xử lý Đổi trả (nhận hàng, Chấp nhận theo từng dòng, Từ chối)                                                    | ✅           | ✅    |
| Nhập kho, điều chỉnh Tồn kho (có ghi lý do)                                                                                 | ✅           | ✅    |
| Kiểm kê                                                                                                                     | ✅           | ✅    |
| Xem danh sách và chi tiết Khách hàng (US-1301)                                                                              | ✅           | ✅    |
| Khoá và mở khoá Tài khoản Khách hàng, bắt buộc nhập lý do khi khoá (US-1302)                                                | ✅           | ✅    |
| Xử lý yêu cầu xoá hoặc ẩn danh dữ liệu                                                                                      | ✅           | ✅    |
| Tạo, sửa, ẩn Sản phẩm và Biến thể                                                                                           | —            | ✅    |
| Quản lý danh sách size và bảng màu                                                                                          | —            | ✅    |
| Đặt giá bán và Giá khuyến mãi                                                                                               | —            | ✅    |
| Tạo, sửa, vô hiệu Voucher                                                                                                   | —            | ✅    |
| Mời, gửi lại Lời mời, sửa họ tên và email, vô hiệu hoá và bật lại Tài khoản Quản lý shop                                    | —            | ✅    |
| Cấu hình vận hành: Phí ship dự phòng, Ngưỡng miễn phí ship, Hạn mức COD (thời gian Giữ hàng là cố định, không cấu hình)     | —            | ✅    |
| Sửa ánh xạ phường/xã sang GHN                                                                                               | —            | ✅    |
| Xem báo cáo Doanh thu, xuất danh sách đơn đã thu tiền cho kế toán                                                           | —            | ✅    |

## 4. Quy tắc kiểm soát

- Mọi thao tác ghi trên back-office được **ghi lịch sử**: ai làm, lúc nào, giá trị trước và sau.
- Điều chỉnh Tồn kho thủ công bắt buộc nhập lý do (ví dụ: kiểm kê, hàng lỗi, hàng mẫu).
- Quản lý shop huỷ đơn (T7, T9, T14) luôn bắt buộc nhập lý do. Người mua tự huỷ (T5, T7) thì không cần.
- Khoá Tài khoản Khách hàng bắt buộc nhập lý do. Mở khoá thì không cần.
- Tài khoản Quản lý shop hoặc Khách hàng bị vô hiệu hoá, Tài khoản Quản lý shop bị Admin đổi email, hoặc Tài khoản bị ẩn danh, thì mọi Phiên đăng nhập của tài khoản đó mất hiệu lực ngay (BR-AUTH-06).
