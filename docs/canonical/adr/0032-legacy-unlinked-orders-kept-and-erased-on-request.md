---
status: accepted
date: 2026-12-12
implementation: not-started
supersedes: [0027]
superseded-by: []
---

# Giữ nguyên Đơn hàng lịch sử chưa gắn Tài khoản và chỉ ẩn danh chúng theo yêu cầu đã xác minh

## Bối cảnh

[ADR 0027](./0027-customer-account-required-to-buy.md) ghi "Mỗi Đơn hàng thuộc đúng một Tài khoản Khách hàng" và suy ra Yêu cầu xoá dữ liệu không còn trường hợp đơn chưa gắn. Điều này chỉ đúng với đơn đặt sau khi bỏ mua hàng không cần Tài khoản. Cơ sở dữ liệu đã có Đơn hàng đặt khi còn checkout vãng lai, với `orders.user_id` rỗng. Không có cách tin cậy để suy ra chủ Tài khoản của các đơn này: gom theo số điện thoại hay email có thể gắn nhầm dữ liệu cá nhân cho người khác.

Chủ dự án chốt cách xử lý ngày 2026-12-12, khi tách Ticket 36 thành các task 112–117.

## Quyết định

Thay câu "Mỗi Đơn hàng thuộc đúng một Tài khoản Khách hàng" và hệ quả "Yêu cầu xoá dữ liệu không còn trường hợp đơn chưa gắn" của ADR 0027:

- Quy tắc một Đơn hàng thuộc đúng một Tài khoản chỉ áp cho Đơn hàng mới. `orders.user_id` tiếp tục nullable để giữ Đơn hàng lịch sử.
- Không tạo, gán hoặc suy đoán Tài khoản cho Đơn hàng lịch sử chưa gắn, kể cả theo số điện thoại hay email.
- Người đặt đơn lịch sử yêu cầu xoá dữ liệu qua kênh hỗ trợ. Quản lý shop tạo yêu cầu riêng, tách khỏi yêu cầu của Tài khoản, rồi xác minh từng đơn theo CMP-05.9.
- Backend tự đối chiếu từng đơn theo CMP-05.9 ([business/06](../business/06-compliance.md)); hợp đồng API ở [compliance §2.4.2](../architecture/modules/administration.md#242-yêu-cầu-xoá-dữ-liệu). Chỉ đơn đạt mới được ẩn danh.

Các quyết định khác của ADR 0027 giữ nguyên.

## Các phương án đã cân nhắc

- Gắn đơn lịch sử vào Tài khoản theo số điện thoại hoặc email: tự động, nhưng có thể gắn nhầm dữ liệu cá nhân. Không chọn.
- Ẩn danh hàng loạt mọi đơn lịch sử: không cần xác minh, nhưng mất dữ liệu vận hành của người không yêu cầu. Không chọn.
- Giữ nguyên và xử lý theo yêu cầu đã xác minh từng đơn (chọn).

## Hệ quả

- Module `compliance` có thêm luồng yêu cầu hỗ trợ cho đơn lịch sử và endpoint xác minh từng đơn ([modules/administration.md](../architecture/modules/administration.md#24-api) mục 2.4).
- Một người có cả đơn đã gắn Tài khoản và đơn lịch sử phải gửi hai yêu cầu riêng.
- Ticket 105 không xoá hoặc gán chủ cho đơn lịch sử.

## Trạng thái triển khai

- Chưa có. Theo dõi: [Ticket 114 (gộp 115)](../../supporting/plan/tasks/todo/114-data-erasure-requests.md), phụ thuộc [Ticket 105](../../supporting/plan/tasks/done/105-remove-guest-checkout.md).
