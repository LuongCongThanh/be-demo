import { Global, Module } from '@nestjs/common';
import { RateLimitStore } from '#src/infrastructure/rate-limit/rate-limit-store.port.js';
import { RedisRateLimitStore } from '#src/infrastructure/rate-limit/redis-rate-limit.store.js';

/** Bộ đếm rate limit dùng chung (Redis) cho `ThrottlerModule` và `EmailThrottlerGuard`. */
@Global()
@Module({
  providers: [RedisRateLimitStore, { provide: RateLimitStore, useExisting: RedisRateLimitStore }],
  exports: [RateLimitStore],
})
export class RateLimitModule {}
