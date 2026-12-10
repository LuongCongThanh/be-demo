import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailSender, type MailLocale } from '#src/infrastructure/mail/mail.port.js';
import {
  activationMail,
  passwordResetMail,
  signupAttemptMail,
  staffInvitationMail,
  type MailContent,
} from '#src/infrastructure/mail/identity-mail-templates.js';
import nodemailer, { type Transporter } from 'nodemailer';

/**
 * Gửi transactional email qua SMTP (nodemailer). Fallback về chỉ log (không
 * gửi thật) khi các biến SMTP_* chưa được set đủ, để local dev và CI vẫn
 * chạy được mà không cần credentials thật — xem .env.example để trỏ tới
 * provider thật (Mailtrap sandbox để test local, hoặc SMTP/SES/SendGrid
 * relay production).
 */
@Injectable()
export class MailService extends MailSender {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    super();
    const host = this.config.get<string>('SMTP_HOST');
    const port = this.config.get<string>('SMTP_PORT');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');

    this.from = this.config.get<string>('SMTP_FROM', 'no-reply@example.com');

    this.transporter =
      host && port && user && pass
        ? nodemailer.createTransport({
            host,
            port: Number(port),
            secure: Number(port) === 465, // 465 = implicit TLS; 587/25 use STARTTLS
            auth: { user, pass },
          })
        : null;

    if (!this.transporter) {
      this.logger.warn('SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS not fully set — emails will only be logged, not actually sent. See .env.example.');
    }
  }

  override async sendActivationLink(to: string, link: string, locale: MailLocale): Promise<void> {
    await this.send(to, `[DEV] Would send activation email to ${to}`, activationMail(link, locale));
  }

  override async sendPasswordResetLink(to: string, link: string, locale: MailLocale): Promise<void> {
    await this.send(to, `[DEV] Would send password reset email to ${to}`, passwordResetMail(link, locale));
  }

  override async sendStaffInvitation(to: string, link: string): Promise<void> {
    await this.send(to, `[DEV] Would send staff invitation email to ${to}`, staffInvitationMail(link));
  }

  override async sendSignupAttempt(to: string, forgotPasswordUrl: string, locale: MailLocale): Promise<void> {
    await this.send(to, `[DEV] Would send sign-up attempt notice to ${to}`, signupAttemptMail(forgotPasswordUrl, locale));
  }

  // Fallback dev/CI dùng chung cho mọi loại email: khi chưa cấu hình SMTP thì
  // chỉ log `devLogMessage` chứ không thử gửi thật. `devLogMessage` do caller
  // truyền vào — KHÔNG bao giờ chứa raw code/token (quy tắc bảo mật,
  // docs/auth-playbook/00-overview.md §5), vì đây vẫn là secret còn dùng được.
  private async send(to: string, devLogMessage: string, content: MailContent): Promise<void> {
    if (!this.transporter) {
      this.logger.log(devLogMessage);
      return;
    }

    await this.transporter.sendMail({ from: this.from, to, ...content });
  }
}
