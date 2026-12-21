---
status: todo
pr:
blocked-by:
  - 98-google-login-links-pending-account
  - 28-cod-checkout
  - 33-staff-order-operations
  - 34-returns-refunds
  - 101-back-office-customers
---

# Yêu cầu xoá dữ liệu cho Tài khoản và cho đơn lịch sử chưa gắn Tài khoản

## Yêu cầu

> Gộp ngày 2026-12-15: Ticket 115 (cùng module, phạm vi nhỏ). Phần 115 còn chờ [Ticket 105](../done/105-remove-guest-checkout.md); phần xoá dữ liệu Tài khoản làm được không cần chờ 105. Phần riêng của Ticket 114 giữ nguyên ở đầu mục; phần gộp ở cuối mục.

**Nguồn:** US-1101 AC1–6, CMP-05.1–05.8, Ticket 36.

- [ ] Khách hàng gửi yêu cầu trong Tài khoản; Khách hàng Chờ kích hoạt hoặc Vô hiệu hoá gửi qua hỗ trợ và được Quản lý shop xác minh.
- [ ] Yêu cầu trong Tài khoản áp dụng cho mọi Đơn hàng đã gắn với Tài khoản đó. Đơn lịch sử chưa gắn Tài khoản thuộc task 115 và phải có yêu cầu hỗ trợ riêng.
- [ ] Chỉ bắt đầu khi mọi Đơn hàng liên quan ở trạng thái cuối và không còn Hoàn tiền chờ; chỉ hoàn tất khi mọi bước ẩn danh bắt buộc thành công.
- [ ] Ẩn danh thông tin cá nhân, giữ dữ liệu kế toán theo CMP-05.2–05.6; thu hồi mọi Phiên, chuyển Tài khoản sang `ANONYMIZED` và chỉ giữ hash của email đã chuẩn hoá chữ thường để chặn đăng ký lại (BR-AUTH-09). Tài khoản `PENDING`, `ACTIVE` hoặc `DISABLED` đều ẩn danh được.
- [ ] Đăng ký, gửi lại Link kích hoạt, quên mật khẩu và Google bằng email trùng hash: trả phản hồi chung như BR-AUTH-01, không tạo Tài khoản, không gửi thư. `disable`/`enable` của Ticket 101 với Tài khoản đã ẩn danh trả `409`.
- [ ] Từ chối yêu cầu hỗ trợ không xác minh được người yêu cầu; bắt buộc lưu lý do trên yêu cầu và audit sự kiện.
- [ ] Các bước ẩn danh có thể retry idempotent; lỗi giữ trạng thái Đang xử lý và phát cảnh báo.
- [ ] API theo [modules/administration.md](../../../../canonical/architecture/modules/administration.md#24-api) mục 2.4: `POST /me/data-erasure-requests`; `GET`, `POST /admin/data-erasure-requests` với `{ userId }`; `POST /admin/data-erasure-requests/:id/verify`, `/reject`, `/process`.
- [ ] Sửa [architecture/11-database.md](../../../../canonical/architecture/11-database.md) cho trạng thái `ANONYMIZED` và cột hash email.
- [ ] Cập nhật schema, test và traceability cho trạng thái, lý do từ chối, retry và điều kiện hoàn tất.

### Phần gộp từ Ticket 115: Xác minh và ẩn danh đơn lịch sử chưa gắn Tài khoản

**Nguồn:** US-1101 AC7, CMP-05.7–05.9, Ticket 36.

- [ ] Quản lý shop tiếp nhận yêu cầu qua hỗ trợ và tạo bằng `POST /admin/data-erasure-requests` với `{ subject: 'legacy_orders' }`; không tạo, gán hoặc liên kết Tài khoản cho Đơn hàng lịch sử ([ADR 0032](../../../../canonical/adr/0032-legacy-unlinked-orders-kept-and-erased-on-request.md)).
- [ ] `PUT /admin/data-erasure-requests/:id/orders/:orderId/verification` nhận `{ orderCode, phoneAtOrder, privateDetail: { type, value } }` và trả `200 { orderId, matched }`; kiểm tra không đạt vẫn trả `200` với `matched: false`. Gọi lại với cùng kết quả trả lại cùng kết quả; kết quả khác cho hồ sơ đã có liên kết trả `409`. Từ chối hoặc xử lý yêu cầu qua `/reject`, `/process` như task 114.
- [ ] Backend tự đối chiếu với dữ liệu đơn, không tin cờ kết quả do client gửi. Loại chi tiết phải thuộc danh sách được hỗ trợ và được kiểm tra ở ranh giới API.
- [ ] Chỉ dùng `orderCode`, `phoneAtOrder` và `privateDetail.value` nhận được trong bộ nhớ; không lưu hoặc ghi giá trị thô của cả ba vào cơ sở dữ liệu, audit, log, trace hay thông báo lỗi. Với hồ sơ đạt, lưu loại kiểm tra, kết quả, người và thời điểm.
- [ ] Chỉ hồ sơ đã xác minh được đưa vào phạm vi yêu cầu. Hồ sơ không đạt chỉ tạo audit tổng quát, không lưu dữ liệu đối chiếu; nếu một số đơn không đạt thì tiếp tục xử lý các đơn đạt, còn nếu không có đơn nào đạt thì từ chối yêu cầu, bắt buộc nhập lý do và ghi audit.
- [ ] Yêu cầu chỉ chuyển sang `verified` khi ít nhất một đơn đạt.
- [ ] Một người có cả đơn đã gắn Tài khoản và đơn lịch sử gửi hai yêu cầu riêng. Không gom đơn chỉ dựa trên số điện thoại.
- [ ] Chỉ xử lý các đơn đã xác minh khi mọi đơn trong phạm vi ở trạng thái cuối và không còn Hoàn tiền chờ; ẩn danh theo CMP-05.2–05.5, giữ dữ liệu kế toán.
- [ ] Không giữ mã đơn hoặc dữ liệu kiểm tra của hồ sơ bị loại; chỉ ghi audit tổng quát rằng có hồ sơ bị loại.
- [ ] Kiểm thử đối chiếu phía Backend, giá trị khớp/không khớp, loại chi tiết không hỗ trợ, phạm vi nhiều đơn, kết quả một phần, không có đơn xác minh được, gọi lại cùng kết quả, `409` khi kết quả khác, chuyển `verified` và bảo toàn đơn chưa gắn.
