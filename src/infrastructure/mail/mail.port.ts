import type { MailLocale } from '#src/infrastructure/mail/identity-mail-templates.js';

export type { MailLocale } from '#src/infrastructure/mail/identity-mail-templates.js';

/** Port gửi email giao dịch; chỉ khai báo các email mà module đang gửi. Link đã chứa raw token: không log. */
export abstract class MailSender {
  /** Link kích hoạt (đặt mật khẩu lần đầu), hạn 24 giờ. */
  abstract sendActivationLink(to: string, link: string, locale: MailLocale): Promise<void>;
  /** Link đặt lại mật khẩu, hạn 1 giờ. */
  abstract sendPasswordResetLink(to: string, link: string, locale: MailLocale): Promise<void>;
  /** Lời mời Quản lý shop (đặt mật khẩu lần đầu ở CMS), hạn 24 giờ, luôn tiếng Việt. */
  abstract sendStaffInvitation(to: string, link: string): Promise<void>;
  /** Báo có người thử đăng ký bằng email đã thuộc một Tài khoản (US-501 AC3). */
  abstract sendSignupAttempt(to: string, forgotPasswordUrl: string, locale: MailLocale): Promise<void>;
}
