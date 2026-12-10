import type { Account } from '#src/modules/auth/models/account.model.js';

/** Loại link đặt mật khẩu gửi qua email (ADR 0022). `INVITATION`: Lời mời Quản lý shop (Ticket 97). */
export const EmailTokenType = { ACTIVATION: 'ACTIVATION', PASSWORD_RESET: 'PASSWORD_RESET', INVITATION: 'INVITATION' } as const;
export type EmailTokenType = (typeof EmailTokenType)[keyof typeof EmailTokenType];

/** Hạn của link: kích hoạt và Lời mời 24 giờ, đặt lại 1 giờ (BR-AUTH-02, BR-AUTH-04). */
export const EMAIL_TOKEN_TTL_MS: Record<EmailTokenType, number> = {
  ACTIVATION: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 60 * 60 * 1000,
  INVITATION: 24 * 60 * 60 * 1000,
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

/** Kích hoạt chỉ cho Khách hàng Chờ kích hoạt, Lời mời chỉ cho Quản lý shop Chờ kích hoạt; đặt lại chỉ cho Tài khoản Hoạt động. */
export function accountAcceptsToken(type: EmailTokenType, account: Pick<Account, 'role' | 'status'>): boolean {
  if (type === EmailTokenType.ACTIVATION) return account.role === 'CUSTOMER' && account.status === 'PENDING';
  if (type === EmailTokenType.INVITATION) return account.role === 'STAFF' && account.status === 'PENDING';
  return account.status === 'ACTIVE';
}
