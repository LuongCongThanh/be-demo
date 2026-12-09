import type { RefreshSession } from '#src/modules/auth/models/auth-token.model.js';

/** Mọi đọc/ghi `refresh_tokens` (chỉ lưu hash). Token qua email ở `EmailTokenRepository`. */
export abstract class AuthTokenRepository {
  abstract createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  abstract findRefreshSession(tokenHash: string): Promise<RefreshSession | null>;
  /** `true` khi request này là request đầu tiên thu hồi token (xoay vòng). */
  abstract claimRefreshToken(id: string): Promise<boolean>;
  abstract revokeRefreshToken(tokenHash: string): Promise<void>;
  /** Thu hồi mọi refresh token còn hiệu lực của các Tài khoản. */
  abstract revokeRefreshTokensOf(userIds: string[]): Promise<void>;
}
