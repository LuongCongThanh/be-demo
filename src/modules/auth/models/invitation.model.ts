import type { EmailTokenRecord } from '#src/modules/auth/models/email-token.model.js';

/** Trạng thái Lời mời (business/07 §2.3): Đang chờ, Đã chấp nhận, Hết hạn. Nguồn duy nhất cho mọi khai báo khác. */
export const INVITATION_STATUSES = ['PENDING', 'ACCEPTED', 'EXPIRED'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

/** Lời mời gần nhất của một Quản lý shop như back-office hiển thị. */
export interface InvitationView {
  status: InvitationStatus;
  expiresAt: Date;
}

/**
 * Suy ra từ token `INVITATION` mới nhất (không có bảng riêng): đã dùng là Đã chấp nhận; bị thu hồi (gửi lại, đổi email,
 * vô hiệu hoá) hoặc quá hạn là Hết hạn; còn lại Đang chờ.
 */
export function invitationViewOf(token: EmailTokenRecord, now: Date): InvitationView {
  let status: InvitationStatus = 'PENDING';
  if (token.usedAt) status = 'ACCEPTED';
  else if (token.revokedAt || token.expiresAt <= now) status = 'EXPIRED';
  return { status, expiresAt: token.expiresAt };
}
