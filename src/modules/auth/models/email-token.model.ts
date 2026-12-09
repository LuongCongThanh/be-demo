import type { Account } from '#src/modules/auth/models/account.model.js';

/** Loại link đặt mật khẩu gửi qua email (ADR 0022). Ticket 97 thêm `INVITATION`. */
export const EmailTokenType = { ACTIVATION: 'ACTIVATION', PASSWORD_RESET: 'PASSWORD_RESET' } as const;
export type EmailTokenType = (typeof EmailTokenType)[keyof typeof EmailTokenType];

/** Hạn của link: kích hoạt 24 giờ, đặt lại 1 giờ (Ticket 96). */
export const EMAIL_TOKEN_TTL_MS: Record<EmailTokenType, number> = {
  ACTIVATION: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 60 * 60 * 1000,
};

/** Dòng `auth_email_tokens` (không có hash). */
export interface EmailTokenRecord {
  id: string;
  userId: string;
  type: EmailTokenType;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
}

export const INVALID_LINK_MESSAGE = 'This link is invalid or has expired';

/** Còn dùng được: chưa dùng, chưa thu hồi, chưa hết hạn. */
export function isUsable(token: EmailTokenRecord, now: Date): boolean {
  return token.usedAt === null && token.revokedAt === null && token.expiresAt > now;
}

/** Kích hoạt chỉ cho Khách hàng Chờ kích hoạt; đặt lại chỉ cho Tài khoản Hoạt động. */
export function accountAcceptsToken(type: EmailTokenType, account: Pick<Account, 'role' | 'status'>): boolean {
  if (type === EmailTokenType.ACTIVATION) return account.role === 'CUSTOMER' && account.status === 'PENDING';
  return account.status === 'ACTIVE';
}
