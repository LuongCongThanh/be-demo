# Kiến trúc hệ thống

> **Tài liệu chính thống**: phải tuân theo khi code.

Trạng thái theo từng tài liệu hoặc từng phần: **Nháp** / **Đã chốt cho MVP** ([quy ước](../../README.md#trạng-thái-tài-liệu)). Nguồn ưu tiên khi mâu thuẫn: [`../business/`](../business/) → [`../adr/`](../adr/) → thư mục này. Thuật ngữ theo [GLOSSARY.md](../../../GLOSSARY.md).

## 1. Tài liệu hệ thống

| Tài liệu                                   | Nội dung                                                                              | Khi nào đọc                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [01-system.md](01-system.md)               | Bối cảnh, stack, sơ đồ, module, quyền sở hữu dữ liệu, phụ thuộc và cây `src/`         | Bắt đầu tìm hiểu hoặc đổi ranh giới module               |
| [03-api.md](03-api.md)                     | Request pipeline, version, route, lỗi, phân trang, idempotency                        | Thiết kế hoặc tra cứu HTTP API                           |
| [04-data-flows.md](04-data-flows.md)       | Transaction, khoá, cuộc đua, inbox/outbox, sự kiện, job, Redis và nguyên tắc tích hợp | Luồng ghi nhiều module, xử lý đồng thời hoặc bất đồng bộ |
| [05-auth-security.md](05-auth-security.md) | Xác thực, phân quyền, rate limit, audit và bảo vệ dữ liệu cá nhân                     | Thay đổi quyền truy cập hoặc xử lý PII                   |
| [08-operations.md](08-operations.md)       | Log, metric, tracing, health check, triển khai, go-live và NFR                        | Vận hành, triển khai hoặc đánh giá hiệu năng/phục hồi    |
| [11-database.md](11-database.md)           | Schema mục tiêu: bảng, cột, ràng buộc, index và khác biệt với schema hiện tại         | Tra cứu mô hình dữ liệu                                  |
| [12-configuration.md](12-configuration.md) | Biến môi trường theo code hiện tại: bắt buộc, mặc định, cách kiểm và nơi đọc          | Cấu hình môi trường hoặc thêm biến                       |

Đọc tổng quan: `01-system` → `03-api` → `05-auth-security`; sau đó chọn module ở mục 2. Khi sửa một tính năng, đọc tài liệu module sở hữu rồi tra các phần dữ liệu, schema, cấu hình hoặc vận hành liên quan. Số đầu tên file là mã chủ đề, không phải thứ tự đọc liên tục.

## 2. Thiết kế từng module

Mỗi tài liệu mô tả trách nhiệm, mô hình, interface, API, luồng, sự kiện và job của module. Phần chưa có trong code là thiết kế đích; hành vi hiện tại theo source. Ranh giới và quyền sở hữu: [01-system §6–8](01-system.md#6-danh-sách-module-mục-tiêu). Chi tiết tích hợp nằm cùng module sở hữu, không có chương tích hợp riêng.

| Tài liệu                                         | Phạm vi                                                                                      | Code hiện tại                                                                                                    |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [administration.md](modules/administration.md)   | Cấu hình vận hành, audit, bằng chứng đồng ý, yêu cầu xoá và lịch sử truy cập dữ liệu cá nhân | `src/modules/administration/compliance/` có bằng chứng đồng ý và đọc lịch sử truy cập; các phần khác theo Ticket |
| [auth.md](modules/auth.md)                       | Đăng nhập, Phiên đăng nhập, token email, Vai trò/Quyền và Google OAuth                       | `src/modules/auth/`                                                                                              |
| [user-profile.md](modules/user-profile.md)       | Hồ sơ, sổ địa chỉ, quản lý Quản lý shop và Khách hàng                                        | `src/modules/user-profile/`                                                                                      |
| [catalog.md](modules/catalog.md)                 | Danh mục, Sản phẩm, Biến thể, Size, Màu, tìm kiếm và kho ảnh                                 | `src/modules/catalog/`                                                                                           |
| [pricing.md](modules/pricing.md)                 | Giá khuyến mãi, Voucher                                                                      | `src/modules/catalog/pricing/`, `src/modules/voucher/`                                                           |
| [cart.md](modules/cart.md)                       | Giỏ hàng server-side của Khách hàng                                                          | `src/modules/cart/`                                                                                              |
| [inventory.md](modules/inventory.md)             | Tồn kho, Hàng chờ xuất, điều chỉnh và Kiểm kê                                                | `src/modules/inventory/`                                                                                         |
| [ordering.md](modules/ordering.md)               | Tính thử, đặt đơn, Đơn hàng và state machine                                                 | `src/modules/checkout/`                                                                                          |
| [payments.md](modules/payments.md)               | COD/online, IPN, Đối soát và adapter VNPay/MoMo                                              | `src/modules/payment/`; phần mục tiêu và hiện trạng ghi trong tài liệu                                           |
| [refunds-returns.md](modules/refunds-returns.md) | Đổi trả và Hoàn tiền                                                                         | Chưa có                                                                                                          |
| [fulfillment.md](modules/fulfillment.md)         | Phí ship, Vận đơn, GHN và ánh xạ địa chỉ                                                     | `src/modules/fulfillment/` có danh mục tỉnh/thành, phường/xã; phần còn lại theo Ticket 32                        |
| [notifications.md](modules/notifications.md)     | Email giao dịch, adapter gửi và nhật ký email                                                | Chưa có module nghiệp vụ; email xác thực gửi qua `infrastructure/mail`                                           |

## 3. Quy ước viết

- Không chép lại quy tắc nghiệp vụ: trích mã `BR-*`, `US-*`, `ADR xxxx`.
- Phần thiết kế mô tả **kiến trúc mục tiêu**. Chỗ code hiện tại khác mục tiêu chỉ ghi ngắn ở mục "hiện trạng" của tài liệu sở hữu (ví dụ [schema §7](11-database.md#7-schema-hiện-tại-khác-mục-tiêu), [auth §10](modules/auth.md#10-hiện-trạng-triển-khai-as-built)), kèm link Ticket sẽ xử lý. `12-configuration` là bản kiểm kê theo code hiện tại.
- Năng lực/thư mục/bảng chưa có bằng chứng trong source phải ghi **target-only / chưa triển khai**. Trạng thái implement tổng thể theo dõi trong [plan](../../supporting/plan/README.md).
- Transaction, inbox/outbox và lịch job dùng chung thuộc `04-data-flows`; module chỉ ghi cách tham gia. Nguyên tắc tích hợp chung ở [§14](04-data-flows.md#14-nguyên-tắc-tích-hợp-bên-ngoài), chi tiết provider thuộc module sở hữu.
- Quyết định khó đảo ngược ghi thành ADR ở [`../adr/`](../adr/); tài liệu ở đây chỉ link tới. Quy ước phân tầng, Port/DI và cấu trúc code theo [conventions](../conventions/README.md).
