import type { Account } from '#src/modules/identity/auth/domain/account.model.js';

export interface EmailVerificationRecord {
  id: string;
  userId: string;
  tokenHash: string;
  attempts: number;
  expiresAt: Date;
  verifiedAt: Date | null;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
}

/** Refresh token kèm Tài khoản chủ sở hữu. */
export interface RefreshSession {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  user: Account;
}
