---
status: done
pr: #348
blocked-by: []
---

# Đưa `Clock` port vào cho luật dựa trên thời gian

## Yêu cầu

**Blocked by:** —

**Nguồn:** [ADR 0016](../../../../canonical/adr/0016-clock-port-for-time-based-rules.md); phát hiện khi rà tài liệu (Ticket 85). Migration kiến trúc lớp (Ticket 49) đã xong, nhưng `Clock` chưa được đưa vào.

### Vấn đề

`src/modules` gọi `new Date()` hoặc `Date.now()` trực tiếp 52 lần, ví dụ `checkout/application/place-cod-order.service.ts:62,66`. Test luật thời gian (TTL quote 15 phút, hạn link thanh toán) phải dùng fake timer, hoặc không kiểm được ranh giới. TTL giỏ vãng lai đã bị bỏ theo ADR 0027; thời hạn lưu Giỏ hàng Khách hàng chưa chốt và không thuộc ticket này. `testing/strategy.md` và `traceability.md` viết như thể đã có `Clock`.

### Việc cần làm

- [x] Port `Clock` (`now(): Date`) ở `src/shared`, adapter hệ thống, và một fake clock cho test.
- [x] Chuyển các chỗ dùng thời gian cho luật nghiệp vụ trong `application/` và `domain/` sang `Clock`. Timestamp chỉ để ghi log hoặc audit thì không bắt buộc chuyển.
- [x] Test ranh giới cho TTL quote và hạn link thanh toán dùng fake clock; không thêm test TTL Giỏ hàng khi business chưa quy định thời hạn.
- [x] Đặt ADR 0016 sang `implementation: done`; sửa `testing/strategy.md`.

## Kết quả

- PR #348. Port `Clock` (`now(): Date`) ở `src/infrastructure/clock/`, không phải `src/shared` (thư mục không có; port dùng chung nằm cạnh adapter): `SystemClock` đăng ký global qua `ClockModule`, `FakeClock` (`set`, `advance`) ở `testing/fake-clock.ts`.
- Mọi `services/` của `src/modules` nhận `Clock` qua DI; `models/` nhận `now` làm tham số; adapter Mã đơn đọc `Clock`; `PaymentService` bỏ tham số `now`. `data/` và `src/infrastructure/` vẫn dùng giờ hệ thống cho timestamp kỹ thuật. Luật R18 của `npm run conventions:check` cấm `new Date()`/`Date.now()` trong `services/` và `models/`.
- Test ranh giới bằng `FakeClock`: TTL quote 15 phút, lần thử thanh toán phút 7, hạn link phút 10 (1 ms trước, đúng và sau mốc). Không thêm test TTL Giỏ hàng.
- Mở rộng khi review (người dùng chọn ngày 2026-12-23): `createTestApp({ clock })` cho API test tua giờ qua HTTP; test U và A qua `Clock` cho BR-PRC-03, BR-VCH-04, BR-AUTH-02, BR-AUTH-04, BR-AUTH-05, năm dòng traceability đó sang `PASS`.
- ADR 0016 `implementation: done`; `testing/strategy.md`, `testing/traceability.md`, quy ước kiến trúc module cập nhật. `FakeClock` của app không tua `clock_timestamp()` trong SQL và hạn JWT.
- Kiểm tra: unit 932/932 (`src/modules`, `scripts`, `src/infrastructure`) và 237/237 sau phần mở rộng; e2e 102/102 (8 spec).
