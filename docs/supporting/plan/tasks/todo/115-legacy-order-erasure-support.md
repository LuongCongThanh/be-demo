---
status: todo
pr:
blocked-by:
  - 28-cod-checkout
  - 33-staff-order-operations
  - 34-returns-refunds
  - 105-remove-guest-checkout
  - 114-account-data-erasure
---

# Xác minh và ẩn danh đơn lịch sử chưa gắn Tài khoản

## Yêu cầu

**Nguồn:** US-1101 AC7, CMP-05.7–05.9, Ticket 36.

- [ ] Quản lý shop tiếp nhận yêu cầu qua hỗ trợ và tạo bằng `POST /admin/data-erasure-requests` với `{ userId: null }`; không tạo, gán hoặc liên kết Tài khoản cho Đơn hàng lịch sử ([ADR 0032](../../../../canonical/adr/0032-legacy-unlinked-orders-kept-and-erased-on-request.md)).
- [ ] `PUT /admin/data-erasure-requests/:id/orders/:orderId/verification` nhận `{ orderCode, phoneAtOrder, corroboratingDetail: { type, value } }` và trả `200 { orderId, included }`; kiểm tra không đạt vẫn trả `200` với `included: false`. Gọi lại với cùng kết quả trả lại cùng kết quả; kết quả khác cho hồ sơ đã có liên kết trả `409`. Từ chối hoặc xử lý yêu cầu qua `/reject`, `/process` như task 114.
- [ ] Backend tự đối chiếu với dữ liệu đơn, không tin cờ kết quả do client gửi. Loại chi tiết phải thuộc danh sách được hỗ trợ và được kiểm tra ở ranh giới API.
- [ ] Chỉ dùng `orderCode`, `phoneAtOrder` và `corroboratingDetail.value` nhận được trong bộ nhớ; không lưu hoặc ghi giá trị thô của cả ba vào cơ sở dữ liệu, audit, log, trace hay thông báo lỗi. Với hồ sơ đạt, lưu loại kiểm tra, kết quả, người và thời điểm.
- [ ] Chỉ hồ sơ đã xác minh được đưa vào phạm vi yêu cầu. Hồ sơ không đạt chỉ tạo audit tổng quát, không lưu dữ liệu đối chiếu; nếu một số đơn không đạt thì tiếp tục xử lý các đơn đạt, còn nếu không có đơn nào đạt thì từ chối yêu cầu, bắt buộc nhập lý do và ghi audit.
- [ ] Yêu cầu chỉ chuyển sang `verified` khi ít nhất một đơn đạt.
- [ ] Một người có cả đơn đã gắn Tài khoản và đơn lịch sử gửi hai yêu cầu riêng. Không gom đơn chỉ dựa trên số điện thoại.
- [ ] Chỉ xử lý các đơn đã xác minh khi mọi đơn trong phạm vi ở trạng thái cuối và không còn Hoàn tiền chờ; ẩn danh theo CMP-05.2–05.5, giữ dữ liệu kế toán.
- [ ] Không giữ mã đơn hoặc dữ liệu kiểm tra của hồ sơ bị loại; chỉ ghi audit tổng quát rằng có hồ sơ bị loại.
- [ ] Kiểm thử đối chiếu phía Backend, giá trị khớp/không khớp, loại chi tiết không hỗ trợ, phạm vi nhiều đơn, kết quả một phần, không có đơn xác minh được, gọi lại cùng kết quả, `409` khi kết quả khác, chuyển `verified` và bảo toàn đơn chưa gắn.
