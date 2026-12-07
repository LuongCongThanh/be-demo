---
status: accepted
date: 2026-09-18
implementation: done
supersedes: []
superseded-by: []
---

# Redis mất kết nối chỉ làm suy giảm tính năng, không bao giờ đánh dấu API replica là unready

## Bối cảnh

ADR gốc không ghi riêng mục này.

## Quyết định

Readiness probe của một replica chỉ phụ thuộc vào PostgreSQL; Redis bị down không bao giờ loại một replica khỏi load balancer. Thay vào đó, mỗi tính năng phụ thuộc Redis tự suy giảm theo cách riêng của nó — các route bị rate-limit fail closed với `503`, cache rơi về (fallback) PostgreSQL — trong khi mọi thứ dựa trên PostgreSQL, kể cả payment webhook, vẫn tiếp tục hoạt động.

## Các phương án đã cân nhắc

Việc gắn readiness với Redis đã bị loại bỏ vì nó sẽ khiến toàn bộ replica bị đưa ra khỏi dịch vụ chỉ vì một dependency thuộc loại cache/rate-limit, một phạm vi ảnh hưởng (blast radius) lớn hơn nhiều so với mức độ quan trọng của dependency đó, và trực tiếp mâu thuẫn với cam kết rằng việc mất Redis không được làm mất trạng thái thương mại (commercial state).

## Hệ quả

ADR gốc không ghi riêng mục này.
