import { Injectable, Logger } from '@nestjs/common';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { EmailLinkService } from '#src/modules/auth/services/email-link/email-link.service.js';
import { sendBestEffort } from '#src/modules/auth/utils/send-best-effort.util.js';
import { mailLocaleOf } from '#src/modules/auth/models/account.model.js';
import { GENERIC_FORGOT_PASSWORD_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

/** Quên mật khẩu (US-503, US-1203, business/07 §3.5). Đặt mật khẩu bằng link ở `POST /auth/set-password`. */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly accounts: AccountRepository,
    private readonly emailLinks: EmailLinkService,
    private readonly mailSender: MailSender,
  ) {}

  /**
   * `ACTIVE` (kể cả Khách hàng Google chưa có mật khẩu) nhận link đặt lại; Khách hàng `PENDING` nhận Link kích hoạt;
   * `DISABLED`, nội bộ `PENDING` và email không tồn tại không nhận gì. Luôn cùng phản hồi (chống dò, quyết định #10).
   * Trạng thái và email đọc ở đây chưa khoá: link chỉ được phát nếu cả hai dưới khoá vẫn như vậy, nên khoá hoặc đổi
   * email chạy song song không để lại link đặt lại cũ, và thư chỉ đi tới email của Tài khoản lúc phát link.
   */
  async forgotPassword(input: { email: string }): Promise<{ message: string }> {
    const account = await this.accounts.findByEmail(input.email);
    const locale = account ? mailLocaleOf(account) : 'vi';

    if (account?.status === 'ACTIVE') {
      const link = await this.emailLinks.tryIssueSetPasswordLink(account.id, 'PASSWORD_RESET', account.email);
      if (link) await this.send(() => this.mailSender.sendPasswordResetLink(account.email, link, locale), account.id);
    } else if (account?.role === 'CUSTOMER' && account.status === 'PENDING') {
      const link = await this.emailLinks.tryIssueSetPasswordLink(account.id, 'ACTIVATION', account.email);
      if (link) await this.send(() => this.mailSender.sendActivationLink(account.email, link, locale), account.id);
    }

    return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
  }

  // Log id Tài khoản, không log email (báo cáo Auth 2026-12-10, rủi ro #5).
  private send(mail: () => Promise<void>, accountId: string): Promise<void> {
    return sendBestEffort(this.logger, mail, `Failed to send a password email to account #${accountId}`);
  }
}
