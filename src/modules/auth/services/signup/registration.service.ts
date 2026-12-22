import { Injectable, Logger } from '@nestjs/common';
import { ConflictError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { ConsentEvidence } from '#src/modules/auth/services/contracts/consent-evidence.port.js';
import { EmailLinkService } from '#src/modules/auth/services/email-link/email-link.service.js';
import { requireConsent } from '#src/modules/auth/utils/require-consent.util.js';
import { sendBestEffort } from '#src/modules/auth/utils/send-best-effort.util.js';
import { mailLocaleOf, type Account } from '#src/modules/auth/models/account.model.js';
import { GENERIC_RESEND_ACTIVATION_MESSAGE, REGISTER_MESSAGE } from '#src/modules/auth/models/auth-rules.js';

export interface RegisterInput {
  email: string;
  fullName: string;
  consent: boolean;
  locale: 'vi' | 'en';
  /** Lựa chọn email marketing riêng, không bắt buộc (CMP-03): có thì ghi cả `false`, vắng thì không ghi. */
  marketingConsent?: boolean;
}

type Mail = () => Promise<void>;

/**
 * Đăng ký Khách hàng bằng Link kích hoạt (US-501, business/07 §3.1, ADR 0022/0026). Mọi request hợp lệ nhận cùng
 * phản hồi; nhánh theo email chỉ khác ở thư gửi đi. Thư luôn gửi sau khi giao dịch đã commit.
 */
@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    private readonly accounts: AccountRepository,
    private readonly consents: ConsentEvidence,
    private readonly emailLinks: EmailLinkService,
    private readonly mailSender: MailSender,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async register(input: RegisterInput): Promise<{ message: string }> {
    // Kiểm như nhau cho mọi email, trước khi phân nhánh: phản hồi không lộ email đã có Tài khoản.
    requireConsent(input.consent);
    const existing = await this.accounts.findByEmail(input.email);
    const mail = existing ? await this.mailForExisting(existing) : await this.createPending(input);
    await this.send(mail, 'sign-up');
    return { message: REGISTER_MESSAGE };
  }

  /** Chỉ Khách hàng Chờ kích hoạt nhận link mới; không tạo Bằng chứng đồng ý thay chủ Tài khoản. */
  async resendActivation(email: string): Promise<{ message: string }> {
    const account = await this.accounts.findByEmail(email);
    if (account?.role === 'CUSTOMER' && account.status === 'PENDING') {
      await this.send(await this.activationMail(account), 'resend activation');
    }
    return { message: GENERIC_RESEND_ACTIVATION_MESSAGE };
  }

  /** Một giao dịch: tạo Khách hàng `PENDING`, ghi đồng ý và lựa chọn marketing (nếu có) kênh `SIGNUP`, phát Link kích hoạt. */
  private async createPending(input: RegisterInput): Promise<Mail> {
    try {
      const { account, link } = await this.transactionRunner.run(async () => {
        const created = await this.accounts.createPendingCustomer({ email: input.email, fullName: input.fullName, locale: input.locale });
        await this.consents.recordDataProcessingConsent(created.id, 'SIGNUP');
        if (input.marketingConsent !== undefined) await this.consents.recordMarketingChoice(created.id, input.marketingConsent, 'SIGNUP');
        return { account: created, link: await this.emailLinks.issueSetPasswordLink(created.id, 'ACTIVATION') };
      });
      return () => this.mailSender.sendActivationLink(account.email, link, input.locale);
    } catch (err) {
      // Đăng ký đồng thời cùng email: request thua chạm unique `email`, giao dịch của nó đã rollback (không có
      // Tài khoản hay bằng chứng thứ hai). Xử lý như email đã có để vẫn trả cùng phản hồi, không lọt 409.
      const winner = err instanceof ConflictError ? await this.accounts.findByEmail(input.email) : null;
      if (!winner) throw err;
      return this.mailForExisting(winner);
    }
  }

  private mailForExisting(account: Account): Promise<Mail> | Mail {
    if (account.role === 'CUSTOMER' && account.status === 'PENDING') return this.activationMail(account);
    // Hoạt động, Vô hiệu hoá hoặc Tài khoản nội bộ: không đổi Tài khoản, chỉ báo chủ email (US-501 AC3).
    const forgotPasswordUrl = this.emailLinks.forgotPasswordUrl(account.role);
    return () => this.mailSender.sendSignupAttempt(account.email, forgotPasswordUrl, mailLocaleOf(account));
  }

  // Khách hàng có thể vừa được kích hoạt hay bị khoá song song: khi đó không phát link, không gửi gì, vẫn cùng phản hồi.
  private async activationMail(account: Account): Promise<Mail> {
    const link = await this.emailLinks.tryIssueSetPasswordLink(account.id, 'ACTIVATION', account.email);
    if (!link) return () => Promise.resolve();
    return () => this.mailSender.sendActivationLink(account.email, link, mailLocaleOf(account));
  }

  // Lỗi gửi không rollback trạng thái: người dùng lấy link mới bằng gửi lại hoặc quên mật khẩu.
  // Không log email (báo cáo Auth 2026-12-10, rủi ro #5): chỉ ghi luồng nào gửi thư.
  private send(mail: Mail, flow: 'sign-up' | 'resend activation'): Promise<void> {
    return sendBestEffort(this.logger, mail, `Failed to send an account email (${flow})`);
  }
}
