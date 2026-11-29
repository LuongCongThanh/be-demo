import { randomInt, randomBytes, createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ms from 'ms';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AuthTokenRepository } from '#src/modules/identity/auth/application/ports/auth-token.repository.js';

const EMAIL_VERIFICATION_TTL_MS = 10 * 60 * 1000; // 10 phút — ngắn vì là code 6 chữ số dễ đoán

/**
 * Sinh và hash các one-time token: email verification (code 6 chữ số) và
 * refresh token (chuỗi hex 32-byte ngẫu nhiên, quyết định #18).
 *
 * Raw token chỉ được trả về cho caller (để gửi email / set cookie) — DB luôn
 * lưu hash SHA-256 của nó, không bao giờ lưu giá trị gốc, giống cách
 * password không bao giờ lưu raw.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly tokens: AuthTokenRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly config: ConfigService,
  ) {}

  private generate(): { rawCode: string; tokenHash: string } {
    const rawCode = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const tokenHash = this.hashRawToken(rawCode);
    return { rawCode, tokenHash };
  }

  /** Sinh chuỗi hex 32-byte ngẫu nhiên (raw) + hash SHA-256 — dùng cho refresh token (không cần user gõ tay, xem quyết định #18). */
  private generateOpaqueToken(): { rawToken: string; tokenHash: string } {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashRawToken(rawToken);
    return { rawToken, tokenHash };
  }

  hashRawToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  /**
   * Tạo email verification token mới cho user, xóa trước mọi token chưa
   * verify đang có (để đăng ký lại / resend không bao giờ để dư hơn 1 token
   * hợp lệ). Cặp delete+create chạy trong một transaction: nếu caller đã mở
   * transaction thì tham gia vào đó, nếu không thì tự mở.
   */
  async createEmailVerificationToken(userId: string): Promise<string> {
    const { rawCode, tokenHash } = this.generate();
    const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);
    await this.transactionRunner.run(() => this.tokens.replaceEmailVerification(userId, tokenHash, expiresAt));
    return rawCode;
  }

  /**
   * Tạo password reset token mới, xoá trước mọi token reset chưa dùng của
   * user (quyết định #8, tránh dư hơn 1 token hợp lệ cùng lúc). TTL cố định
   * 1 giờ (không đọc từ config, khác refresh token) — xem 01-setup.md.
   */
  async createPasswordResetToken(userId: string): Promise<string> {
    const { rawToken, tokenHash } = this.generateOpaqueToken();
    await this.tokens.replacePasswordReset(userId, tokenHash, this.expiryFromNow('1h'));
    return rawToken;
  }

  /** Tạo refresh token mới (chuỗi hex 32-byte), TTL đọc từ `REFRESH_TOKEN_TTL` — không hardcode số ngày. */
  async createRefreshToken(userId: string): Promise<string> {
    const { rawToken, tokenHash } = this.generateOpaqueToken();
    const ttl = this.config.get<string>('REFRESH_TOKEN_TTL', '7d') as ms.StringValue;
    await this.tokens.createRefreshToken(userId, tokenHash, this.expiryFromNow(ttl));
    return rawToken;
  }

  private expiryFromNow(ttl: ms.StringValue): Date {
    return new Date(Date.now() + ms(ttl));
  }
}
