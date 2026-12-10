import type { MailLocale } from '#src/infrastructure/mail/identity-mail-templates.js';
import { MailSender } from '#src/infrastructure/mail/mail.port.js';

export type SentMail =
  | { kind: 'activation'; to: string; link: string; locale: MailLocale }
  | { kind: 'password-reset'; to: string; link: string; locale: MailLocale }
  | { kind: 'staff-invitation'; to: string; link: string; locale: MailLocale }
  | { kind: 'signup-attempt'; to: string; link: string; locale: MailLocale };

/** Hộp thư giả cho e2e: ghi lại mọi thư thay vì gửi SMTP. */
export class MailSink extends MailSender {
  readonly sent: SentMail[] = [];

  async sendActivationLink(to: string, link: string, locale: MailLocale): Promise<void> {
    this.sent.push({ kind: 'activation', to, link, locale });
  }

  async sendPasswordResetLink(to: string, link: string, locale: MailLocale): Promise<void> {
    this.sent.push({ kind: 'password-reset', to, link, locale });
  }

  async sendStaffInvitation(to: string, link: string): Promise<void> {
    this.sent.push({ kind: 'staff-invitation', to, link, locale: 'vi' });
  }

  async sendSignupAttempt(to: string, forgotPasswordUrl: string, locale: MailLocale): Promise<void> {
    this.sent.push({ kind: 'signup-attempt', to, link: forgotPasswordUrl, locale });
  }

  to(email: string): SentMail[] {
    return this.sent.filter((mail) => mail.to === email);
  }

  /** Token trong link của thư cuối gửi tới `email`. */
  lastTokenFor(email: string): string {
    const mail = this.to(email).at(-1);
    if (!mail || mail.kind === 'signup-attempt') throw new Error(`no set-password link was mailed to ${email}`);
    return new URL(mail.link).searchParams.get('token')!;
  }

  clear(): void {
    this.sent.length = 0;
  }
}
