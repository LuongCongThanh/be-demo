---
status: accepted
date: 2026-11-28
implementation: done
supersedes: []
superseded-by: []
---

# Thời gian nghiệp vụ đi qua `Clock` port

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Mọi code nghiệp vụ đọc giờ hiện tại qua một `Clock` port của project (cùng kiểu với `TransactionRunner`), không gọi thẳng `new Date()` hay `Date.now()`. Adapter production trả giờ hệ thống; test dùng fake clock đặt và tua được. Lý do: nhiều luật phụ thuộc mốc thời gian (Giữ hàng 15 phút và link thanh toán 10 phút, BR-INV-05; giỏ vãng lai 30 ngày, BR-CRT-02 (Ghi chú 2026-12-09: [ADR 0027](./0027-customer-account-required-to-buy.md) bỏ mua hàng không cần Tài khoản, mốc này không còn); hiệu lực Voucher, BR-VCH-04; Giá khuyến mãi, BR-PRC-03; 7 × 24 giờ Đổi trả, BR-RET-01; ngày Hoàn tất theo giờ Việt Nam, BR-REV-01), và API test chạy app thật cần kiểm đúng các mốc đó mà không chờ thời gian thật. Port được đưa vào trong chuỗi migrate Hexagonal (ADR 0015), ở module đầu tiên cần nó, rồi lần lượt các module còn lại.

Endpoint hoặc cơ chế tua giờ cho E2E full-stack chỉ được đăng ký trong môi trường test; build production không có nó.

## Các phương án đã cân nhắc

- **Sửa trực tiếp timestamp trong DB** (lùi `created_at`, `expires_at` trước khi gọi API): không cần đổi code, nhưng test biết chi tiết lưu trữ, vỡ khi đổi schema, và không dùng được cho logic đọc giờ hiện tại trong bộ nhớ (link thanh toán phút 7 và 10).
- **`vi.useFakeTimers()`**: đủ cho unit, nhưng không dùng được qua HTTP với app thật, Prisma và driver Postgres, và có thể làm treo timer của thư viện.
- **Chờ thời gian thật**: không khả thi với mốc 15 phút hay 7 ngày.

## Hệ quả

ADR gốc không ghi riêng mục này.

## Trạng thái triển khai

- Đã có ([Ticket 86](../../supporting/plan/tasks/done/86-clock-port.md)): port `Clock` (`now(): Date`) ở `src/infrastructure/clock/clock.port.ts`, adapter `SystemClock` đăng ký global qua `ClockModule`, fake `FakeClock` (`set`, `advance`) ở `src/infrastructure/clock/testing/fake-clock.ts`. Mọi `services/` của `src/modules` nhận `Clock` qua DI; `models/` nhận `now` làm tham số. Luật R18 của `npm run conventions:check` cấm `new Date()` và `Date.now()` trong `services/` và `models/` (trừ spec).
- Ngoài phạm vi: adapter trong `data/` (timestamp `revokedAt`, `usedAt`, chữ ký và thời điểm gửi Cổng ngoài) và `src/infrastructure/` (rate limit, ký Cloudinary) vẫn đọc giờ hệ thống.
- API test tua giờ bằng `createTestApp({ clock: new FakeClock() })` (`test/support/create-test-app.ts`), thay provider `Clock` cho riêng spec đó; không có endpoint tua giờ. Chỉ code đọc `Clock` theo đồng hồ giả: SQL so hạn bằng `clock_timestamp()` của Postgres (Giữ hàng) và hạn JWT vẫn theo giờ thật, nên spec dùng đồng hồ giả không kiểm các mốc đó.
