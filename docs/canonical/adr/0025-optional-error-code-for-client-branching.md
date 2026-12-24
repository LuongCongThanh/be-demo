---
status: accepted
date: 2026-12-09
implementation: partial
supersedes: []
superseded-by: []
---

# Response lỗi có trường `code` tuỳ chọn, chỉ khi client phải rẽ nhánh

## Bối cảnh

Response lỗi hiện chỉ có `{ statusCode, message, requestId }` ([error-logging-conventions.md](../conventions/error-logging-conventions.md)). Ticket 96 và 98 cần client phân biệt vài lỗi để đổi giao diện: link đặt mật khẩu không còn hiệu lực (hiện nút gửi lại), Google login lần đầu thiếu đồng ý dữ liệu (hiện checkbox rồi gọi lại). Chỉ có `statusCode` và `message` thì client phải so chuỗi `message`, nên sửa câu chữ là hỏng client.

Ngược lại, BR-AUTH-01 đòi các lỗi đăng nhập (sai mật khẩu, sai bề mặt, Tài khoản Vô hiệu hoá hoặc Chờ kích hoạt) giống hệt nhau để không lộ email tồn tại hay loại Tài khoản.

## Quyết định

- Response lỗi có thêm trường `code` **tuỳ chọn**: chuỗi `snake_case` ổn định, là một phần của contract. Đổi hoặc bỏ một `code` là Breaking Change.
- Chỉ gắn `code` cho lỗi mà client cần rẽ nhánh giao diện. Hai giá trị đầu tiên: `invalid_link` (Ticket 96) và `consent_required` (Ticket 103, Google dùng lại ở 98); cả hai là `InvalidInputError` (`400`). Ticket 100 thêm `current_password_incorrect` và `password_not_set` ở `PUT /me/password`, cũng là `InvalidInputError`. `code` không đổi lớp lỗi hay HTTP status: chọn lớp lỗi theo bảng ở error-logging-conventions.md như mọi lỗi khác.
- Lỗi chống dò tài khoản (BR-AUTH-01, BR-AUTH-08) **không bao giờ** có `code`; body của chúng giống hệt nhau.
- Lỗi cũ không bổ sung `code` hàng loạt; chỉ thêm khi có client cần.
- ADR này thay câu "Thêm `code` là thay đổi API Contract, cần Ticket riêng" ở [03-api.md §4](../architecture/03-api.md#4-định-dạng-lỗi): `code` được thêm trong Ticket 96 vì Ticket 98 cần ngay, không cần Ticket riêng. Các mã mục tiêu khác ở §4 (`OUT_OF_STOCK`…) thêm theo Ticket của nghiệp vụ tương ứng.

## Các phương án đã cân nhắc

- **Client so chuỗi `message`**: bị loại vì `message` là câu cho người đọc, sửa câu chữ sẽ làm hỏng client.
- **Mỗi trường hợp một HTTP status riêng** (ví dụ `428` cho thiếu đồng ý): bị loại vì số status ít, nhiều lỗi khác nhau vẫn trùng status, và status lạ khó hiểu với proxy và client.
- **`code` bắt buộc ở mọi lỗi**: bị loại vì phải đặt tên cho hàng trăm lỗi chưa client nào cần, và mâu thuẫn với yêu cầu lỗi đăng nhập không được phân biệt được.

## Hệ quả

- Ticket 96 thêm `code` vào lỗi nghiệp vụ dùng chung, `AllExceptionsFilter` và schema lỗi trong OpenAPI, rồi cập nhật error-logging-conventions.md §2 và 03-api.md §4. Trường mới tuỳ chọn nên không phải Breaking Change.
- Danh sách `code` nằm trong OpenAPI; CMS và Storefront rẽ nhánh theo `code`, không theo `message`.

## Trạng thái triển khai

Đã có (Ticket 96): `code` tuỳ chọn trên `BusinessError` (`ERROR_CODES` ở `src/common/errors/business-errors.ts`), `AllExceptionsFilter`, `ErrorResponseDto` trong OpenAPI, và `invalid_link` ở `POST /auth/set-password`. Ticket 103 thêm `consent_required` ở `POST /auth/register` và `POST /auth/set-password` (Link kích hoạt của Tài khoản thiếu bằng chứng đồng ý hoặc phiên bản không khớp, theo [ADR 0026](./0026-auth-legacy-consent-and-coordinated-release.md)). Ticket 100 thêm `current_password_incorrect` (sai mật khẩu hiện tại) và `password_not_set` (Tài khoản chưa có mật khẩu) ở `PUT /me/password`. Ticket 30 thêm `invalid_transition` (`409`) ở `POST /orders/:code/cancel` khi trạng thái đơn không cho Khách hàng huỷ. Ticket 127 thêm `invalid_province` và `invalid_ward` (`400`) ở `POST /checkout/quote`, `POST` và `PATCH /me/addresses`. Còn lại: `POST /auth/google` dùng `consent_required` ở Ticket 98. Các quyết định lỗi chống dò ở trên giữ nguyên.
