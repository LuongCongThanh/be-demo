# Thiết kế từng module

> **Tài liệu chính thống**: phải tuân theo khi code.

Mỗi file mô tả thiết kế đích của một module: trách nhiệm, bảng, interface, API, luồng, sự kiện, job. Phần chưa có trong code được ghi "chưa triển khai"; hành vi hiện tại theo source. Ranh giới và quyền sở hữu bảng: [02-modules.md](../02-modules.md).

| Tài liệu                                   | Phạm vi                                                | Code hiện tại                                          |
| ------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------ |
| [admin-config.md](./admin-config.md)       | `settings`, cấu hình vận hành                          | chưa có                                                |
| [cart.md](./cart.md)                       | Giỏ Khách hàng và Khách vãng lai, gộp giỏ              | `src/modules/cart/`                                    |
| [catalog.md](./catalog.md)                 | Danh mục, Sản phẩm, Biến thể, Size, Màu, ảnh, tìm kiếm | `src/modules/catalog/`                                 |
| [compliance.md](./compliance.md)           | Đồng ý xử lý dữ liệu, yêu cầu xoá, lịch sử truy cập    | chưa có                                                |
| [fulfillment.md](./fulfillment.md)         | Phí ship, Vận đơn GHN, webhook, địa chỉ                | chưa có                                                |
| [identity.md](./identity.md)               | Tài khoản, đăng nhập, phiên, Tài khoản nội bộ, RBAC    | `src/modules/identity/`                                |
| [inventory.md](./inventory.md)             | Tồn kho, Hàng chờ xuất, điều chỉnh, Kiểm kê            | `src/modules/inventory/`                               |
| [notifications.md](./notifications.md)     | Email giao dịch, nhật ký email                         | chưa có                                                |
| [ordering.md](./ordering.md)               | Tính thử, đặt đơn, Đơn hàng, state machine             | `src/modules/checkout/` (Tính thử, đặt đơn COD)        |
| [payments.md](./payments.md)               | Thanh toán COD/online, IPN, Đối soát                   | `src/modules/payment/` (chưa có route HTTP)            |
| [pricing.md](./pricing.md)                 | Giá khuyến mãi, Voucher                                | `src/modules/catalog/pricing/`, `src/modules/voucher/` |
| [refunds-returns.md](./refunds-returns.md) | Đổi trả, Hoàn tiền                                     | chưa có                                                |
