import { randomBytes, createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ms from 'ms';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';

/**
 * Sinh và hash token ngẫu nhiên: refresh token và token trong link email
 * (chuỗi hex 32-byte, quyết định #18).
 *
 * Raw token chỉ được trả về cho caller (để gửi email / set cookie) — DB luôn
 * lưu hash SHA-256 của nó, không bao giờ lưu giá trị gốc, giống cách
 * password không bao giờ lưu raw.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly tokens: AuthTokenRepository,
    private readonly config: ConfigService,
    private readonly clock: Clock,
  ) {}

  /** Sinh chuỗi hex 32-byte ngẫu nhiên (raw) + hash SHA-256 — dùng cho refresh token và link email (không cần user gõ tay, xem quyết định #18). */
  generateOpaqueToken(): { rawToken: string; tokenHash: string } {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashRawToken(rawToken);
    return { rawToken, tokenHash };
  }

  hashRawToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  /** Tạo refresh token mới (chuỗi hex 32-byte), TTL đọc từ `REFRESH_TOKEN_TTL` — không hardcode số ngày. */
  async createRefreshToken(userId: string): Promise<string> {
    const { rawToken, tokenHash } = this.generateOpaqueToken();
    const ttl = this.config.get<string>('REFRESH_TOKEN_TTL', '7d') as ms.StringValue;
    await this.tokens.createRefreshToken(userId, tokenHash, this.expiryFromNow(ttl));
    return rawToken;
  }

  private expiryFromNow(ttl: ms.StringValue): Date {
    return new Date(this.clock.now().getTime() + ms(ttl));
  }
}
