---
status: done
pr: #229
blocked-by: []
---

# Tài liệu cấu hình, hợp đồng lỗi và request pipeline theo code hiện tại

## Yêu cầu

**Blocked by:** —

**Cross-repo blocked by:** —

**Nguồn:** rà soát tài liệu chính thống sau Ticket 85 (PR #227). Người dùng duyệt phạm vi ngày 07/12/2026.

### Vấn đề

| Tài liệu                                              | Nói                                                                         | Code                                                                                                                                  |
| ----------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| README, `.env.example`                                | Bảng biến môi trường thiếu nhiều biến, không nói biến nào chỉ có trong mẫu  | `src/config/env.validation.ts` khai 29 biến; `REDIS_URL`, `S3_*`, `GHN_*` không được đọc ở đâu                                        |
| `architecture/03-api.md` §4                           | Response lỗi có `code` và `details`                                         | `AllExceptionsFilter` chỉ trả `statusCode`, `message`, `requestId`                                                                    |
| `architecture/03-api.md` §1                           | Rate limit bằng Redis; thứ tự guard chung                                   | `ThrottlerModule` dùng bộ nhớ của process, 20 request/phút; guard gắn theo route                                                      |
| `architecture/03-api.md` §5, §6                       | Phân trang `page` + `pageSize`, response `items`; đặt đơn là `POST /orders` | `paginate.ts` trả `{ data, meta: { page, limit, total, totalPages } }`; route thật là `POST /checkout/orders/COD`                     |
| `modules/identity.md` §10, `05-auth-security.md` §9.1 | Chưa có `/auth/google`, `PATCH /me`, `/me/addresses`                        | Có trong `auth.controller.ts`, `me.controller.ts`, migration `20261122190000_customer_profile_addresses`                              |
| `modules/inventory.md` §3.1, §4                       | Checkout và cart chưa gọi `InventoryService`; bảng API theo thiết kế đích   | `checkout-calculator.service.ts`, `place-cod-order.service.ts`, `cart.service.ts` gọi; `inventory.controller.ts` có 4 route khác bảng |
| `modules/pricing.md`                                  | Checkout chưa gọi Voucher                                                   | `checkout-calculator.service.ts` gọi `evaluate`, `place-cod-order.service.ts` gọi `recordUsage`                                       |
| `11-database.md` §7.1, `modules/cart.md` §4           | `carts.session_id` là UUID                                                  | Cột `VarChar(64)`; header `X-Cart-Session` không được kiểm; server chỉ sinh `randomUUID()` khi thiếu header                           |
| ADR 0008                                              | `implementation: done`                                                      | Chỉ có readiness Postgres (`prisma-health.indicator.ts`); chưa có Redis client, throttler chạy trong bộ nhớ                           |
| `architecture/08-observability.md` §1                 | Log JSON có cấu trúc                                                        | `AppLogger` là `ConsoleLogger` thêm tiền tố `[requestId]`                                                                             |

### Cách làm

1. Viết `docs/canonical/architecture/12-configuration.md`: mọi biến trong `env.validation.ts` và biến script đọc trực tiếp; bắt buộc hay không, mặc định, cách kiểm, ai đọc, tác dụng; biến chỉ có trong `.env.example`. Link từ README, `docs/canonical/architecture/README.md`, `docs/README.md`, `config-environment-conventions.md`.
2. Viết lại `03-api.md` §1 (pipeline theo code), §4 (shape lỗi thật, ánh xạ Prisma, khoảng trống `code`), §5 (phân trang thật); sửa `POST /orders` ở §6.
3. Thêm bảng lỗi (class → HTTP → khi dùng) vào `conventions/error-logging-conventions.md`.
4. Sửa các dòng lệch trong bảng trên. Không viết lại lời văn quyết định của ADR 0008; chỉ đổi `implementation` và thêm `## Trạng thái triển khai`.

### Ngoài phạm vi

- Không sửa code, `.env.example` hay cấu hình. Biến thừa trong `.env.example` và comment code trỏ tới `docs/auth-playbook/00-overview.md` (đã không còn) là việc tiếp theo.
- Ma trận Quyền theo route, phần còn lại của `inventory.md`, dòng traceability, runbook chạy local, các mục placeholder trong ADR.

### Tiêu chí hoàn tất

- [x] Mỗi biến trong `env.validation.ts` có một dòng trong `12-configuration.md`, khớp code.
- [x] `03-api.md` §1, §4, §5, §6 và bảng lỗi khớp `configure-app.ts`, `app.module.ts`, `all-exceptions.filter.ts`, `business-errors.ts`, `paginate.ts`.
- [x] Các dòng trong bảng "Vấn đề" khớp code hoặc ghi rõ là khoảng trống.
- [x] `npx prettier --check` qua cho file đổi; link tương đối không hỏng.
