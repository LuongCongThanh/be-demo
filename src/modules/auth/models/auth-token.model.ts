import type { Account } from '#src/modules/auth/models/account.model.js';

/**
 * Kết quả claim refresh token để xoay vòng: `claimed` là request này thắng; `rotated` là token đã bị xoay vòng
 * (reuse, BR-AUTH-05); `revoked` là token bị thu hồi vì logout, logout-all, đổi mật khẩu hay vô hiệu hoá.
 */
export type RefreshClaim = 'claimed' | 'rotated' | 'revoked';

/** Refresh token kèm Tài khoản chủ sở hữu. */
export interface RefreshSession {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  /** Set only when the token was rotated; presenting a rotated token again is reuse (BR-AUTH-05). */
  rotatedAt: Date | null;
  user: Account;
}
