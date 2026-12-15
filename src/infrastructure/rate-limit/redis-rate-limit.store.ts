import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { RateLimitRecord, RateLimitStore, RateLimitStoreUnavailableError } from '#src/infrastructure/rate-limit/rate-limit-store.port.js';

/** Mọi key của rate limit nằm dưới prefix này (test e2e xoá theo `rl:*`). */
export const RATE_LIMIT_KEY_PREFIX = 'rl:';

// Cửa sổ trượt như storage trong bộ nhớ của @nestjs/throttler: mỗi hit hết hạn riêng sau `ttl`
// (sorted set, score = thời điểm hết hạn); vượt `limit` thì chặn `blockDuration` rồi đếm lại từ 0.
// Một script nên nhiều instance đếm nguyên tử; giờ lấy từ Redis `TIME` để các instance không lệch đồng hồ.
// KEYS: hits, block. ARGV: ttl ms, limit, blockDuration ms. Trả { totalHits, ms tới khi hit cũ nhất hết, blocked 0/1, ms block }.
const INCREMENT_SCRIPT = `
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local block = tonumber(ARGV[3])
local time = redis.call('TIME')
local nowUs = tonumber(time[1]) * 1000000 + tonumber(time[2])
local now = math.floor(nowUs / 1000)
local function untilOldestExpires()
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  if oldest[2] == nil then return ttl end
  return math.max(tonumber(oldest[2]) - now, 0)
end
local blockTtl = redis.call('PTTL', KEYS[2])
if blockTtl > 0 then
  return { redis.call('ZCARD', KEYS[1]), untilOldestExpires(), 1, blockTtl }
end
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
if block <= 0 and redis.call('ZCARD', KEYS[1]) >= limit then
  return { redis.call('ZCARD', KEYS[1]) + 1, untilOldestExpires(), 1, untilOldestExpires() }
end
redis.call('ZADD', KEYS[1], now + ttl, nowUs .. '-' .. redis.call('ZCARD', KEYS[1]))
redis.call('PEXPIRE', KEYS[1], ttl)
local hits = redis.call('ZCARD', KEYS[1])
if block > 0 and hits > limit then
  redis.call('SET', KEYS[2], '1', 'PX', block)
  redis.call('DEL', KEYS[1])
  return { hits, ttl, 1, block }
end
return { hits, untilOldestExpires(), 0, 0 }
`;

type IncrementReply = [number, number, number, number];

const toSeconds = (ms: number) => Math.ceil(ms / 1000);

/**
 * `RateLimitStore` trên Redis (`REDIS_URL`). Không xếp hàng lệnh khi mất kết nối: lệnh lỗi ngay
 * và ném `RateLimitStoreUnavailableError`; app vẫn khởi động khi Redis chết (ADR 0008).
 */
@Injectable()
export class RedisRateLimitStore extends RateLimitStore implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger(RedisRateLimitStore.name);
  private readonly redis: Redis;
  private errorLogged = false;

  constructor(config: ConfigService) {
    super();
    this.redis = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
      commandTimeout: 1_000,
      keyPrefix: RATE_LIMIT_KEY_PREFIX,
    });
    // Log lỗi kết nối một lần cho mỗi lần mất kết nối, không lặp theo từng lần thử lại.
    this.redis.on('error', (error: Error) => {
      if (this.errorLogged) return;
      this.errorLogged = true;
      this.log.warn(`Redis unavailable for rate limiting: ${error.message}`);
    });
    this.redis.on('ready', () => {
      this.errorLogged = false;
    });
  }

  async onModuleInit(): Promise<void> {
    // Chờ kết nối đầu để request ngay sau khởi động không nhận 503 oan; lỗi đã log ở listener `error`,
    // ioredis tự thử lại sau đó.
    await this.redis.connect().catch(() => undefined);
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }

  async increment(key: string, ttl: number, limit: number, blockDuration: number): Promise<RateLimitRecord> {
    const [totalHits, hitsTtl, blocked, blockTtl] = await this.run(
      () =>
        this.redis.eval(INCREMENT_SCRIPT, 2, `throttle:${key}:hits`, `throttle:${key}:block`, ttl, limit, blockDuration) as Promise<IncrementReply>,
    );
    return { totalHits, timeToExpire: toSeconds(hitsTtl), isBlocked: blocked === 1, timeToBlockExpire: toSeconds(blockTtl) };
  }

  async acquireOnce(key: string, ttlMs: number): Promise<boolean> {
    return (await this.run(() => this.redis.set(key, '1', 'PX', ttlMs, 'NX'))) === 'OK';
  }

  private async run<T>(command: () => Promise<T>): Promise<T> {
    try {
      return await command();
    } catch (error) {
      throw new RateLimitStoreUnavailableError(error);
    }
  }
}
