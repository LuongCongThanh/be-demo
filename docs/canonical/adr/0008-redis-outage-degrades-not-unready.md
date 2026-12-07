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

- Đã có: readiness `GET /api/v1/health/ready` chỉ kiểm PostgreSQL (`src/infrastructure/observability/health/prisma-health.indicator.ts`, `SELECT 1`); Redis không nằm trong readiness.
- Chưa có: app chưa có Redis client; không file nào trong `src/` đọc `REDIS_URL` ([12-configuration.md §4](../architecture/12-configuration.md#4-biến-có-trong-envexample-nhưng-không-được-đọc)). Vì vậy chưa có tính năng nào phụ thuộc Redis để suy giảm: rate limit (`ThrottlerModule`, `EmailThrottlerGuard`) đếm trong bộ nhớ process nên không có hành vi fail closed `503`, và chưa có cache ([03-api.md §1](../architecture/03-api.md#1-request-pipeline)).
