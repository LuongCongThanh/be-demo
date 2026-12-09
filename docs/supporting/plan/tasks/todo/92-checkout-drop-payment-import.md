---
status: todo
pr:
blocked-by: []
---

# Bỏ `PaymentModule` khỏi `imports` của `CheckoutModule` khi chưa dùng

## Yêu cầu

**Blocked by:** —

**Nguồn:** Ticket 85 phát hiện khi rà `src/modules/checkout`.

### Vấn đề

- `checkout/checkout.module.ts:15,25`: import và khai `PaymentModule` trong `imports`.
- Không file nào trong `src/modules/checkout/` dùng `PaymentService` hay thứ gì của `payment`; đặt đơn hiện chỉ có COD.
- `PaymentModule` không được import ở module nào khác. Dòng này được thêm ở PR #156 (Ticket 29 phần 01) để chuẩn bị cho phần 02.

Import thừa làm app dựng provider của `payment` (cấu hình Cổng, adapter VNPay/MoMo) mà không dùng, và làm `CheckoutModule` trông như đã phụ thuộc `payment`.

### Hành vi mong đợi

- `CheckoutModule.imports` chỉ gồm module mà checkout đang dùng.
- Hành vi, route và Swagger không đổi.

### Việc cần làm

- [ ] Xoá import và mục `PaymentModule` trong `checkout.module.ts`.
- [ ] Kiểm app vẫn khởi động khi thiếu biến môi trường của VNPay/MoMo.

### Tiêu chí hoàn tất

- [ ] `grep -rn "PaymentModule" src/modules/checkout` không còn kết quả.
- [ ] `npm run build`, `typecheck`, `lint`, `test`, `test:e2e` đạt; `openapi:write` diff rỗng.

### Ngoài phạm vi

- Xoá module `payment`, hoặc đổi code của nó.
- Nối checkout với `payment` cho đơn online: [Ticket 29](29-online-payment/spec.md) phần 02.

### Rủi ro

[Ticket 29](29-online-payment/spec.md) phần 02 cho `checkout` gọi `PaymentService` (chiều `checkout → payment`, [payments.md §1](../../../../canonical/architecture/modules/payments.md#1-trách-nhiệm)), nên sẽ thêm lại đúng dòng này. Chỉ làm Ticket này khi phần 02 chưa bắt đầu. Nếu phần 02 đã bắt đầu, chuyển Ticket sang `wontfix` với lý do đó.

### Cách kiểm thử

Theo [testing/strategy.md](../../../../canonical/testing/strategy.md): không thêm test mới vì hành vi không đổi. Bộ API test hiện có (`test/storefront/checkout/`, `test/system/checkout-race.e2e-spec.ts`) chạy app thật qua `test/support/create-test-app.ts`, nên khởi động app thiếu provider nào là đỏ. Contract test (`openapi:write` + `git diff --exit-code`) bảo đảm Swagger không đổi.
