import type { Redis } from 'ioredis';
import { RATE_LIMIT_KEY_PREFIX } from '#src/infrastructure/rate-limit/redis-rate-limit.store.js';

/** Xoá mọi bộ đếm rate limit (`rl:*`) để mỗi test bắt đầu từ 0; bộ đếm Redis sống qua các test và các lần chạy. */
export async function clearRateLimitKeys(redis: Redis): Promise<void> {
  const keys = await redis.keys(`${RATE_LIMIT_KEY_PREFIX}*`);
  if (keys.length > 0) await redis.del(...keys);
}
