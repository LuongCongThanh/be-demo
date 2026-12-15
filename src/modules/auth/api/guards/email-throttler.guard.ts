import { createHash } from 'node:crypto';
import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { RateLimitStore } from '#src/infrastructure/rate-limit/rate-limit-store.port.js';

const TTL_MS = 60_000;

/**
 * Guard độc lập, KHÔNG kế thừa ThrottlerGuard (kế thừa sẽ cộng dồn metadata với guard toàn cục):
 * 1 request mỗi phút cho mỗi cặp route + email, đếm trên `RateLimitStore` (Redis) nên mọi instance
 * chia chung bộ đếm (Ticket 107).
 *
 * - Key gồm route và sha256 của email đã chuẩn hoá, không lưu email nguyên văn trong Redis.
 * - Thiếu email: không đếm, ValidationPipe trả 400; mức chung theo IP của `RateLimitGuard` vẫn áp.
 *   Không gộp mọi client sau cùng NAT vào một bộ đếm IP (Ticket 107, Q2).
 * - Store lỗi: `RateLimitStoreUnavailableError` đi tiếp ra `503` (fail closed, ADR 0008).
 */
@Injectable()
export class EmailThrottlerGuard implements CanActivate {
  constructor(private readonly store: RateLimitStore) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ body?: { email?: unknown }; route?: { path?: string }; url?: string }>();
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) return true;

    const route = req.route?.path ?? req.url;
    const emailHash = createHash('sha256').update(email).digest('hex');
    if (await this.store.acquireOnce(`email:${route}:${emailHash}`, TTL_MS)) return true;

    throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
  }
}
