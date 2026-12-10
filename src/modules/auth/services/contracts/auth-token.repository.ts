import type { RefreshClaim, RefreshSession } from '#src/modules/auth/models/auth-token.model.js';

/** Mọi đọc/ghi `refresh_tokens` (chỉ lưu hash). Token qua email ở `EmailTokenRepository`. */
export abstract class AuthTokenRepository {
  abstract createRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  abstract findRefreshSession(tokenHash: string): Promise<RefreshSession | null>;
  /** Thu hồi token để xoay vòng nếu chưa bị thu hồi (đánh dấu `rotatedAt`); không được thì cho biết vì sao. */
  abstract claimRefreshToken(id: string): Promise<RefreshClaim>;
  abstract revokeRefreshToken(tokenHash: string): Promise<void>;
  /** Thu hồi mọi refresh token còn hiệu lực của các Tài khoản. */
  abstract revokeRefreshTokensOf(userIds: string[]): Promise<void>;
}
