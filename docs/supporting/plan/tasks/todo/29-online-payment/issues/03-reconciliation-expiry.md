# 03: Đối soát và hết hạn đơn chờ thanh toán

Status: todo
Blocked by: 02

- Job Đối soát mỗi 5 phút hỏi Cổng cho lần thử `PENDING`, đi qua cùng bước xác nhận và inbox của IPN (sửa bug serialize `bigint` của #129).
- Job mỗi phút huỷ Đơn `PENDING_PAYMENT` quá 15', giải phóng Giữ hàng và lượt Voucher; khoá Đơn trước nên tuần tự với bước xác nhận.
