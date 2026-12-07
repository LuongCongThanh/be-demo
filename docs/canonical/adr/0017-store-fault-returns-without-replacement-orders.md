---
status: accepted
date: 2026-11-29
implementation: not-started
supersedes: []
superseded-by: []
---

# Đổi trả do lỗi cửa hàng: có ngoại lệ, nhưng không có đơn thay thế ở MVP

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Mỗi Đổi trả có một Lý do Đổi trả bắt buộc: `defective`, `wrong_item` hoặc `changed_mind` (BR-RET-10). Lý do này quyết định hai việc: lệnh cấm Đổi trả hàng giảm trên 50% chỉ áp cho `changed_mind` (BR-RET-03), và cửa hàng chịu phí ship gửi trả khi lỗi thuộc về mình (BR-RET-06). Hàng lỗi hoặc giao sai vẫn dùng chung hạn 7 ngày (BR-RET-01); sau hạn đó là bảo hành, nằm ngoài hệ thống.

Kể cả khi lỗi do cửa hàng, "đổi" vẫn là trả hàng + Hoàn tiền + Người mua đặt đơn mới và trả tiền (BR-RET-05). Phí ship gửi trả xử lý ngoài hệ thống: Staff hoàn riêng và ghi chú vào yêu cầu; số Hoàn tiền theo BR-RET-07 không cộng phí này, nên giới hạn tổng hoàn ≤ số thực nhận (BR-REF-06) vẫn giữ nguyên.

## Các phương án đã cân nhắc

- **Đơn thay thế 0đ do Staff tạo**: trải nghiệm tốt nhất cho hàng lỗi, nhưng phải miễn BR-ORD-09 (Tổng tiền đơn > 0), thêm một đường tạo đơn không qua Tính thử và Thanh toán, và một đường trừ Tồn kho mới. Để sang Giai đoạn 2.
- **Cộng phí ship gửi trả vào Hoàn tiền**: gom tiền về một chỗ, nhưng tiền hoàn có thể vượt số đã thu khi đơn được miễn phí ship, phá BR-REF-06.
- **Giữ lệnh cấm tuyệt đối cho hàng giảm trên 50%**: đơn giản nhất, nhưng nhiều khả năng trái Luật Bảo vệ quyền lợi người tiêu dùng 2023 với hàng lỗi. Pháp chế xác nhận trước go-live ([06-compliance.md](../business/06-compliance.md) mục 6).

## Hệ quả

- Bảng Đổi trả cần cột lý do, sửa được và ghi lịch sử cho tới khi xét Chấp nhận/Từ chối.
- Với hàng lỗi, Người mua tạm thời trả tiền hai lần (đơn mới trước, Hoàn tiền sau). Đây là chi phí trải nghiệm đã chấp nhận cho MVP.

## Trạng thái triển khai

- Chưa có: bảng Đổi trả, Lý do Đổi trả và luồng Hoàn tiền. Theo dõi: [Ticket 34](../../supporting/plan/tasks/todo/34-returns-refunds/spec.md).
