---
status: accepted
date: 2026-12-22
implementation: done
supersedes: []
superseded-by: []
---

# `checkout` đọc Cấu hình vận hành qua Port, ghép ở composition root

## Bối cảnh

Ticket 89 cho Admin sửa ba Cấu hình vận hành: phí ship dự phòng, ngưỡng miễn phí ship và hạn mức COD (US-1002). Trước Ticket 89, `checkout` dùng ba hằng số `DEFAULT_SHIPPING_FEE`, `DEFAULT_FREE_SHIPPING_THRESHOLD`, `DEFAULT_COD_LIMIT` trong `models/checkout-pricing.ts`. Bảng `settings` thuộc `administration` (11-database §1). Chiều gọi hiện có (`module-architecture-conventions.md` §7) không cho `checkout → administration`, và đọc thẳng bảng của module khác trái ADR 0015.

Người dùng chọn phương án ngày 2026-12-22 (Ticket 89, câu hỏi Q3).

## Quyết định

- `checkout` khai Port `CheckoutSettings` trong `services/contracts/checkout-settings.port.ts`, một hàm `getOperationalSettings()` trả ba số VND. `checkout` không import `administration`.
- Adapter là `AdministrationService` (class công khai của `administration`), ghép ở `src/composition/checkout-settings.module.ts` như `consent-evidence.module.ts` (ADR 0026).
- Calculator đọc Port mỗi lần Tính thử và mỗi lần kiểm lại khi đặt đơn, không cache (Q6). Hạn mức COD đi vào kết quả tính (`codLimit`), nên ba giá trị đều thuộc fingerprint: sửa cấu hình sau Tính thử làm đặt đơn trả `409` với Tính thử cũ, như khi giá hay tồn đổi (BR-ORD-08).
- Thiếu dòng trong `settings` thì dùng đúng ba hằng số cũ, nên hành vi không đổi tới khi Admin sửa (Q5).

## Các phương án đã cân nhắc

- Thêm chiều `checkout → administration`: `administration` là module quản trị, để module nghiệp vụ phụ thuộc vào nó ngược với ADR 0026.
- Cache cấu hình trong bộ nhớ: nhiều instance sẽ lệch nhau tới khi hết hạn cache, trong khi một lookup PK mỗi lần Tính thử là đủ nhanh.
- Giữ hằng số, cấu hình qua biến môi trường: Admin không sửa được trên CMS, trái US-1002.

## Hệ quả

- Mỗi Tính thử và mỗi lần đặt đơn thêm một truy vấn đọc `settings` (ba dòng, theo PK).
- Đổi cấu hình làm mọi Tính thử còn hạn thành cũ: người mua phải Tính thử lại.
- Module khác cần Cấu hình vận hành khai Port riêng, không dùng lại Port của `checkout`.

## Trạng thái triển khai

Đã triển khai ở Ticket [89](../../supporting/plan/tasks/todo/89-back-office-audit-and-settings.md): Port `CheckoutSettings` trong `src/modules/checkout/services/contracts/`, ghép ở `src/composition/checkout-settings.module.ts`.
