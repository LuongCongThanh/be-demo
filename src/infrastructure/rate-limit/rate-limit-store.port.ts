import { ThrottlerStorage } from '@nestjs/throttler';
import { UnavailableError } from '#src/common/errors/business-errors.js';

export type RateLimitRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

/**
 * Store rate limit không dùng được (Redis lỗi). Là `UnavailableError` nên mặc định ra `503`
 * (fail closed, ADR 0008); `RateLimitGuard` chỉ bỏ qua nó cho route dùng mức chung.
 */
export class RateLimitStoreUnavailableError extends UnavailableError {
  constructor(cause?: unknown) {
    super('Rate limit store unavailable', { cause });
  }
}

/**
 * Bộ đếm rate limit dùng chung cho mọi instance. Lỗi hạ tầng ném `RateLimitStoreUnavailableError`.
 */
export abstract class RateLimitStore implements ThrottlerStorage {
  /** Đếm một lần gọi theo cửa sổ cố định `ttl` ms của `@nestjs/throttler`; vượt `limit` thì chặn `blockDuration` ms. */
  abstract increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string): Promise<RateLimitRecord>;
  /** Giữ `key` trong `ttlMs`: `true` nếu lần gọi này lấy được, `false` nếu key còn hạn (giới hạn 1 lần mỗi cửa sổ). */
  abstract acquireOnce(key: string, ttlMs: number): Promise<boolean>;
}
