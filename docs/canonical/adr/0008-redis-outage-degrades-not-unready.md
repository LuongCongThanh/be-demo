---
status: accepted
date: 2026-09-18
implementation: partial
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

## Trạng thái triển khai

- Đã có: readiness `GET /api/v1/health/ready` chỉ kiểm PostgreSQL (`src/infrastructure/observability/health/prisma-health.indicator.ts`, `SELECT 1`); Redis không nằm trong readiness. Health mang `@SkipThrottle()` nên không chạm Redis.
- Đã có (Ticket 107): rate limit đếm trên Redis (`src/infrastructure/rate-limit/`). App khởi động được khi Redis chết; lệnh Redis lỗi ngay, không xếp hàng. "Route bị rate limit fail closed" được hiện thực là: route có giới hạn riêng (`@Throttle` hoặc `EmailThrottlerGuard`, tức mọi route Auth chống dò và, từ Ticket 127, hai route `/provinces`) trả `503`; route chỉ chịu mức chung 20 request/phút cho qua và log warn, để thao tác nghiệp vụ vẫn chạy như [04-data-flows.md §13](../architecture/04-data-flows.md#13-vai-trò-của-redisbullmq-và-khi-redis-lỗi).
- Chưa có: cache dùng Redis, metric và cảnh báo khi Redis lỗi.
