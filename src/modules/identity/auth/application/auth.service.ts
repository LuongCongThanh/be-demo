import { Injectable } from '@nestjs/common';
import { AuthTokenRepository } from '#src/modules/identity/auth/application/ports/auth-token.repository.js';

/** Phần công khai của auth cho feature khác trong `identity`. */
@Injectable()
export class AuthService {
  constructor(private readonly tokens: AuthTokenRepository) {}

  /** Thu hồi mọi refresh token còn hiệu lực của các Tài khoản (gọi trong giao dịch đang mở của caller). */
  revokeRefreshTokens(accountIds: string[]): Promise<void> {
    return this.tokens.revokeRefreshTokensOf(accountIds);
  }
}
