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

`src/modules` gọi `new Date()` hoặc `Date.now()` trực tiếp 52 lần, ví dụ `checkout/application/place-cod-order.service.ts:62,66`. Test luật thời gian (TTL quote 15 phút, hạn link thanh toán) phải dùng fake timer, hoặc không kiểm được ranh giới. TTL giỏ vãng lai đã bị bỏ theo ADR 0027; thời hạn lưu Giỏ hàng Khách hàng chưa chốt và không thuộc ticket này. `testing/strategy.md` và `traceability.md` viết như thể đã có `Clock`.

### Việc cần làm

- [ ] Port `Clock` (`now(): Date`) ở `src/shared`, adapter hệ thống, và một fake clock cho test.
- [ ] Chuyển các chỗ dùng thời gian cho luật nghiệp vụ trong `application/` và `domain/` sang `Clock`. Timestamp chỉ để ghi log hoặc audit thì không bắt buộc chuyển.
- [ ] Test ranh giới cho TTL quote và hạn link thanh toán dùng fake clock; không thêm test TTL Giỏ hàng khi business chưa quy định thời hạn.
- [ ] Đặt ADR 0016 sang `implementation: done`; sửa `testing/strategy.md`.
