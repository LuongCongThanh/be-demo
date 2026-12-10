import type { EmailTokenRecord, EmailTokenType } from '#src/modules/auth/models/email-token.model.js';

/** Đọc/ghi `auth_email_tokens` (chỉ lưu hash). Caller khoá dòng `users` của Tài khoản trước mọi lệnh ghi. */
export abstract class EmailTokenRepository {
  /** Thu hồi mọi token cùng loại còn dùng được của Tài khoản rồi tạo token mới. */
  abstract replace(userId: string, type: EmailTokenType, tokenHash: string, expiresAt: Date): Promise<void>;
  /** Thu hồi mọi token cùng loại còn dùng được (Google kích hoạt Tài khoản: Link kích hoạt cũ hết hiệu lực). */
  abstract revokeUsable(userId: string, type: EmailTokenType): Promise<void>;
  /** Thu hồi mọi token còn dùng được, mọi loại (vô hiệu hoá, Admin đổi email: không link cũ nào còn dùng được). */
  abstract revokeAllUsable(userId: string): Promise<void>;
  abstract findByHash(tokenHash: string): Promise<EmailTokenRecord | null>;
  /** Token mới nhất của loại này cho từng Tài khoản (không có thì không có phần tử); trạng thái Lời mời suy ra từ đây. */
  abstract findLatestOfType(userIds: string[], type: EmailTokenType): Promise<EmailTokenRecord[]>;
  /**
   * Đánh dấu token đã dùng và thu hồi token cùng loại còn lại. `false` khi token đã dùng hoặc bị thu hồi
   * trước đó (điều kiện nằm trong WHERE).
   */
  abstract consume(token: Pick<EmailTokenRecord, 'id' | 'userId' | 'type'>): Promise<boolean>;
}
