import { Injectable, Logger } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerRequest } from '@nestjs/throttler';
import { RateLimitStoreUnavailableError } from '#src/infrastructure/rate-limit/rate-limit-store.port.js';

// Khoá metadata `@Throttle()` ghi lên handler/class (@nestjs/throttler không export hằng `THROTTLER_LIMIT`).
// `rate-limit.guard.spec.ts` dùng `@Throttle` thật nên đổi khoá ở bản thư viện mới sẽ làm test đỏ.
const THROTTLER_LIMIT = 'THROTTLER:LIMIT';
const WARN_INTERVAL_MS = 60_000;

/**
 * `ThrottlerGuard` toàn cục với hành vi khi store rate limit lỗi (Ticket 107, Q1):
 * route có `@Throttle` riêng (các route Auth chống dò) fail closed `503`; route chỉ dùng mức chung
 * cho qua và log warn (tối đa một lần mỗi phút), để thao tác nghiệp vụ vẫn chạy khi Redis lỗi (ADR 0008).
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  private readonly log = new Logger(RateLimitGuard.name);
  private lastWarnAt = 0;

  protected override async handleRequest(requestProps: ThrottlerRequest): Promise<boolean> {
    try {
      return await super.handleRequest(requestProps);
    } catch (error) {
      if (!(error instanceof RateLimitStoreUnavailableError) || this.hasOwnLimit(requestProps)) throw error;
      this.warnFailOpen();
      return true;
    }
  }

  private hasOwnLimit({ context, throttler }: ThrottlerRequest): boolean {
    const limit: unknown = this.reflector.getAllAndOverride(`${THROTTLER_LIMIT}${throttler.name}`, [context.getHandler(), context.getClass()]);
    return limit !== undefined;
  }

  private warnFailOpen(): void {
    const now = Date.now();
    if (now - this.lastWarnAt < WARN_INTERVAL_MS) return;
    this.lastWarnAt = now;
    this.log.warn('Rate limit store unavailable: default limit skipped (fail open) until it recovers');
  }
}
