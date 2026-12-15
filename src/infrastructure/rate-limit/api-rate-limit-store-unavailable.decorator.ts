import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponseDto } from '#src/common/swagger/error-response.dto.js';

/**
 * Khai `503` cho route fail closed khi store rate limit (Redis) lỗi: route có `@Throttle` riêng
 * hoặc `EmailThrottlerGuard` (Ticket 107, ADR 0008). `rate-limit-openapi.spec.ts` kiểm route Auth không thiếu.
 */
export const ApiRateLimitStoreUnavailable = () =>
  ApiResponse({ status: 503, description: 'Rate limit store unavailable — retry later', type: ErrorResponseDto });
