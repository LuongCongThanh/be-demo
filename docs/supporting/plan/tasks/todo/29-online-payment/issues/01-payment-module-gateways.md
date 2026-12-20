# 01: Module payment và adapter VNPay/MoMo

Status: done · PR: [#156](https://github.com/LuongCongThanh/be-demo/pull/156)

- Bảng `payments`, `payment_notifications` (migration `20261129120000_payments`).
- Module `payment` theo kiến trúc chung; class công khai `PaymentService`: `startAttempt` (lần thử `PENDING`, hạn link = đặt đơn + 10', đóng từ phút 7), `issueLink` (gọi Cổng ngoài giao dịch, retry trả link đã lưu), `receiveNotification` (xác minh chữ ký, inbox chống trùng).
- Port `PaymentGatewayClient`, adapter VNPay/MoMo cùng hợp đồng: tạo link, xác minh IPN, hỏi trạng thái.
- Sửa bug #129: querydr VNPay là JSON, ký chuỗi `|` theo thứ tự cố định và xác minh chữ ký phản hồi; IPN MoMo ký bằng `accessKey` của merchant (body không có trường này); link MoMo có `orderExpireTime`.
- Lỗi chung mới `UnavailableError` (503) cho Cổng không dùng được hoặc thiếu cấu hình.
- Chưa có endpoint: phần 02 thêm route trong `checkout`, nên Swagger chưa đổi.

## Ghi chú khi làm

- Inbox: `receiveNotification` trả `duplicate: true` chỉ khi cùng khoá đã `processed_at`; ghi inbox rồi lỗi giữa chừng thì lần gửi lại (IPN hoặc Đối soát) vẫn được xử lý. Phần 02 gọi `receiveNotification`, áp dụng tác động và `markNotificationProcessed` trong cùng một giao dịch.
- IPN và Đối soát của cùng kết quả cho cùng `dedupKey` (VNPay không đưa `vnp_ResponseCode` vào khoá vì querydr dùng mã này cho kết quả gọi API).
- VNPay `vnp_CreateDate` của link lấy theo lúc tạo lần thử, để querydr gửi lại đúng giá trị đó ở `vnp_TransactionDate` (#129 dùng thời điểm gọi Cổng nên hai bên lệch nhau).
- Message 503 trả client là câu chung; tên biến thiếu chỉ ghi log server.

## Cần đối chiếu sandbox trước khi bật MoMo ở production

- `orderExpireTime` (phút còn lại tới hạn link, ít nhất 1): tên, đơn vị và giá trị tối thiểu chưa xác nhận được (trang tài liệu MoMo v3 chặn truy cập tự động). Nếu MoMo đòi tối thiểu 10 phút, lần thử bắt đầu sau phút 0 sẽ bị từ chối hoặc link sống quá hạn đơn; tiền về muộn khi đó đi theo luồng tiền về ngoài dự kiến (phần 02).
- Mã `resultCode` chờ (`1000`, `7000`, `7002`, `9000`) và định dạng chữ ký phản hồi API query (chưa dùng để quyết định; phản hồi chỉ được đối chiếu merchant và mã giao dịch).
- MoMo từ chối tạo lại link cho cùng `orderId`: retry sau timeout của lần thử đó trả 503, người mua tạo lần thử mới nếu còn trước phút 7.
