---
status: todo
pr:
blocked-by: []
---

# Đưa `Clock` port vào cho luật dựa trên thời gian

## Yêu cầu

**Blocked by:** —

**Nguồn:** [ADR 0016](../../../../canonical/adr/0016-clock-port-for-time-based-rules.md); phát hiện khi rà tài liệu (Ticket 85). Migration kiến trúc lớp (Ticket 49) đã xong, nhưng `Clock` chưa được đưa vào.

### Vấn đề

`src/modules` gọi `new Date()` hoặc `Date.now()` trực tiếp 52 lần, ví dụ `checkout/application/place-cod-order.service.ts:62,66`. Test của luật thời gian (TTL quote 15 phút, hạn link thanh toán, TTL giỏ khách) phải dùng fake timer, hoặc không kiểm được ranh giới. `testing/strategy.md` và `traceability.md` viết như thể đã có `Clock`.

### Việc cần làm

- [ ] Port `Clock` (`now(): Date`) ở `src/shared`, adapter hệ thống, và một fake clock cho test.
- [ ] Chuyển các chỗ dùng thời gian cho luật nghiệp vụ trong `application/` và `domain/` sang `Clock`. Timestamp chỉ để ghi log hoặc audit thì không bắt buộc chuyển.
- [ ] Test ranh giới cho TTL quote và TTL giỏ khách dùng fake clock.
- [ ] Đặt ADR 0016 sang `implementation: done`; sửa `testing/strategy.md`.
