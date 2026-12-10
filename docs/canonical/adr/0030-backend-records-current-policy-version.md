---
status: accepted
date: 2026-12-10
implementation: Ticket 110
supersedes: [0026]
superseded-by: []
---

# Backend ghi phiên bản chính sách đang hiệu lực, client chỉ gửi `consent`

## Bối cảnh

[ADR 0026](./0026-auth-legacy-consent-and-coordinated-release.md) bắt form gửi `policyVersion` của nội dung đã hiển thị; Backend so với `PRIVACY_POLICY_VERSION` và lưu nguyên giá trị đó. Không có endpoint nào trả phiên bản đang hiệu lực, nên client phải hardcode chuỗi phiên bản. Mỗi lần đổi chính sách, Backend và client phải deploy cùng lúc; lệch một bên thì mọi lượt đăng ký, kích hoạt và Google lần đầu đều nhận `400 consent_required`.

Chủ dự án quyết định ngày 2026-12-10, sau khi xét đánh đổi bên dưới.

## Quyết định

Thay gạch đầu dòng "Form gửi `policyVersion`" của ADR 0026 và phương án ADR 0026 đã loại "Backend lưu phiên bản mới nhất":

- `POST /auth/register`, `POST /auth/set-password` và `POST /auth/google` bỏ `policyVersion` khỏi body. Client chỉ gửi `consent`.
- Khi ghi Bằng chứng đồng ý, Backend lưu `PRIVACY_POLICY_VERSION` đang hiệu lực lúc ghi. Backend không còn so phiên bản; `consent_required` chỉ còn nghĩa là thiếu `consent=true` ở nơi cần đồng ý.
- Đây là breaking change: client còn gửi `policyVersion` nhận 400 (`forbidNonWhitelisted`).

Các quyết định khác của ADR 0026 giữ nguyên.

## Các phương án đã cân nhắc

- Giữ ADR 0026, client hardcode phiên bản: bằng chứng đúng nội dung đã hiển thị, nhưng đổi chính sách cần deploy đồng thời và dễ chặn toàn bộ đăng ký.
- Giữ `policyVersion`, thêm endpoint công khai trả phiên bản hiện tại để client lấy động: giữ được bằng chứng đúng nghĩa và bỏ hardcode, nhưng thêm một endpoint và một lượt gọi. Không chọn.
- Backend ghi phiên bản đang hiệu lực (chọn): client đơn giản nhất, không còn lỗi do lệch phiên bản.

## Hệ quả

- Bằng chứng ghi phiên bản đang hiệu lực lúc ghi, không phải phiên bản người dùng chắc chắn đã thấy. Hai giá trị chỉ lệch khi người dùng mở form trước lúc đổi chính sách và gửi sau đó; trong khoảng ấy bằng chứng có thể ghi phiên bản người dùng chưa đọc. Quy trình đổi chính sách nên đổi `PRIVACY_POLICY_VERSION` cùng lúc nội dung chính sách mới được phục vụ.
- `GLOSSARY.md` định nghĩa **Bằng chứng đồng ý** theo phiên bản đang hiệu lực lúc ghi.
- `acceptsPolicyVersion` không còn ai gọi; Port `ConsentEvidence` chỉ cần ghi đồng ý và đọc bằng chứng đã có.
