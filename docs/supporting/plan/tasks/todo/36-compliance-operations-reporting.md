---
status: todo
pr:
blocked-by:
  - 94-two-fixed-roles
  - 28-cod-checkout
  - 33-staff-order-operations
  - 34-returns-refunds
  - 103-signup-activation-and-consent
  - 98-google-login-links-pending-account
  - 101-back-office-customers
---

# Đồng ý dữ liệu, vận hành và báo cáo

## Yêu cầu

**What to build:** Admin có thể cấu hình vận hành và xuất dữ liệu kế toán, trong khi hệ thống ghi Consent, xử lý ErasureRequest và truy cập dữ liệu cá nhân theo quy tắc hợp lệ.

**Blocked by:** 94-two-fixed-roles, 28-cod-checkout, 33-staff-order-operations, 34-returns-refunds, 103-signup-activation-and-consent, 98-google-login-links-pending-account, 101-back-office-customers

- [ ] Checkout thu Consent không tick sẵn; lưu riêng consent xử lý dữ liệu và email marketing kèm phiên bản chính sách, thời điểm và kênh. Bảng `consents` và interface bằng chứng đồng ý do phần compliance ở Ticket 103 làm; Auth không ghi trực tiếp bảng này. Consent lúc đăng ký, kích hoạt lại Khách hàng cũ thiếu bằng chứng và Google do Ticket [103](../done/103-signup-activation-and-consent.md) và [98](98-google-login-links-pending-account.md) làm (rà soát 2026-12-09). Không tạo lại bảng/service đồng ý; checkout gọi cùng interface, gửi và kiểm `policyVersion` của chính sách đã hiển thị, không lưu mặc định một phiên bản thay cho bản client gửi.
- [ ] Cấu hình FallbackShippingFee, FreeShippingThreshold, CodLimit và ánh xạ phường/xã GHN chỉ bởi Admin, qua Quyền `ADMINISTRATION_SETTINGS_VIEW` và `ADMINISTRATION_SETTINGS_MANAGE` (tên chốt 2026-12-02, workspace `phase-0-decisions` ticket 03); Quản lý shop không có hai Quyền này (Quyền tính từ `AccountType`, Ticket [94](../done/94-two-fixed-roles.md)). API cho CMS (cms#05/07, quyết định 2026-12-02: Settings ở lại Phase 4 trong ticket này): đọc và cập nhật ba giá trị qua endpoint Back-office; mỗi lần thay đổi ghi lịch sử (giá trị trước/sau, người thực hiện, thời điểm) và có endpoint đọc lịch sử đó.
- [ ] Yêu cầu xoá dữ liệu chỉ bắt đầu khi mọi đơn liên quan đã chót và không còn Hoàn tiền chờ; hoàn tất chỉ khi tất cả bước bắt buộc thành công.
- [ ] Đơn Khách vãng lai chưa gắn Tài khoản không dùng yêu cầu xoá trong tài khoản; Staff có thể lập yêu cầu riêng qua kênh hỗ trợ với số điện thoại và mã đơn, xác minh người yêu cầu trước khi xử lý, rồi chỉ ẩn danh khi mọi đơn liên quan đã ở trạng thái cuối và không còn Hoàn tiền chờ (US-1101 AC1, AC4–5; CMP-05).
- [ ] Mở chi tiết Khách hàng hoặc Đơn hàng và tra cứu số điện thoại tạo lịch sử truy cập; mở danh sách đơn không tạo log. Chi tiết Khách hàng là `GET /admin/customers/:id`, tìm Khách hàng theo số điện thoại là `GET /admin/customers?q=`, cả hai của Ticket [101](101-back-office-customers.md).
- [ ] Ẩn danh Tài khoản Khách hàng (business/08 §4.2): `UserStatus` thêm trạng thái Đã ẩn danh; Tài khoản `PENDING`, `ACTIVE` hoặc `DISABLED` đều ẩn danh được; thu hồi mọi phiên; chỉ giữ hash của email (chuẩn hoá chữ thường) để chặn đăng ký lại (BR-AUTH-09). Đăng ký, gửi lại Link kích hoạt, quên mật khẩu và Google bằng email trùng hash: phản hồi chung như BR-AUTH-01, không tạo Tài khoản, không gửi thư. `disable`/`enable` của Ticket 101 trả `409` với Tài khoản Đã ẩn danh. Sửa `architecture/11-database.md` cho trạng thái mới và cột hash email.
- [ ] Báo cáo Doanh thu chỉ tính đơn Hoàn tất, tách tiền hàng và Phí ship, trừ Hoàn tiền Đổi trả đúng quy tắc.
- [ ] Admin xuất danh sách đơn đã thu tiền theo ngày làm dữ liệu cho kế toán nhưng không tích hợp hoá đơn điện tử.
- [ ] Khi Buyer yêu cầu thông tin xuất hoá đơn, lưu ảnh chụp tùy chọn `invoice_info` theo Order gồm tên công ty, mã số thuế (MST), địa chỉ và email nhận hoá đơn; xuất các trường này cùng payment/order reference và thời điểm, số tiền đã thu trong danh sách kế toán. Order không yêu cầu hoá đơn để trống các trường; đây chỉ là dữ liệu hỗ trợ quy trình thủ công, không phát hành hoặc tích hợp hoá đơn điện tử.
