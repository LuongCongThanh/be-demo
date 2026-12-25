import { createHash, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Custom header đặt ở Developer Portal của GHN (Webhook configuration → Order), spec 128 Q6. */
export const GHN_WEBHOOK_SECRET_HEADER = 'x-ghn-webhook-secret';

/**
 * Xác thực callback GHN bằng secret trong header (GHN không ký callback). So sánh constant-time trên SHA-256 của hai
 * chuỗi nên độ dài khác nhau không làm lộ gì và không ném lỗi. Thiếu `GHN_WEBHOOK_SECRET` thì từ chối mọi callback (Q7).
 */
@Injectable()
export class GhnWebhookSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('GHN_WEBHOOK_SECRET')?.trim();
    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    const received = request.headers[GHN_WEBHOOK_SECRET_HEADER];
    if (!expected || typeof received !== 'string' || !timingSafeEqual(digest(received), digest(expected))) {
      throw new UnauthorizedException('Invalid GHN webhook secret');
    }
    return true;
  }
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}
