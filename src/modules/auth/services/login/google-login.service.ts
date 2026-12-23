import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { ConflictError, UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { ConsentEvidence } from '#src/modules/auth/services/contracts/consent-evidence.port.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import { GoogleIdentityVerifier } from '#src/modules/auth/services/contracts/google-identity.verifier.js';
import { SessionIssuerService, type LoginResult } from '#src/modules/auth/services/login/session-issuer.service.js';
import { requireConsent, consentMustBeRecorded } from '#src/modules/auth/utils/require-consent.util.js';
import type { Account } from '#src/modules/auth/models/account.model.js';
import { ClientSurface } from '#src/modules/auth/models/client-surface.js';
import { EmailTokenType } from '#src/modules/auth/models/email-token.model.js';

export interface GoogleLoginInput {
  idToken: string;
  /** Chỉ cần khi tạo Tài khoản mới hoặc kích hoạt Tài khoản chưa có Bằng chứng đồng ý (`consent_required`). */
  consent?: boolean;
  /** Ngôn ngữ storefront khi tạo Tài khoản mới; mặc định `vi`. */
  locale?: 'vi' | 'en';
  /** Lựa chọn email marketing lần đầu: ghi khi Tài khoản chưa có lựa chọn, không ghi đè (Ticket 112 Q2). */
  marketingConsent?: boolean;
}

interface VerifiedGoogle {
  subject: string;
  email: string;
  name?: string;
}

function invalidGoogle(): UnauthenticatedError {
  return new UnauthenticatedError('Invalid Google credentials');
}

/**
 * Đăng nhập Google trên storefront (US-502, business/07 §3.2, ADR 0026). Xác minh Google và kiểm Tài khoản được
 * phép trước khi hỏi đồng ý: lỗi chống dò (`401`, không `code`) luôn đứng trước `consent_required`. Mọi ghi và cấp
 * phiên chạy trong một giao dịch, sau khi khoá dòng `users`.
 */
@Injectable()
export class GoogleLoginService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly google: GoogleIdentityVerifier,
    private readonly consents: ConsentEvidence,
    private readonly emailTokens: EmailTokenRepository,
    private readonly issuer: SessionIssuerService,
    private readonly transactionRunner: TransactionRunner,
    private readonly config: ConfigService,
    private readonly clock: Clock,
  ) {}

  async googleLogin(input: GoogleLoginInput, surface: ClientSurface): Promise<LoginResult> {
    // Back-office không có đăng nhập Google (US-1202 AC3): từ chối trước khi
    // xác minh idToken; không có bí mật nào để lộ nên không cần cân thời gian.
    if (surface === ClientSurface.BACKOFFICE) throw invalidGoogle();
    const identity = await this.verify(input.idToken);

    const existing = await this.accounts.findByGoogleSubjectOrEmail(identity.subject, identity.email);
    if (existing) return this.signInExisting(existing.id, identity, input);

    requireConsent(input.consent);
    try {
      return await this.transactionRunner.run(async () => {
        const created = await this.accounts.createGoogleCustomer({
          email: identity.email,
          fullName: identity.name ?? identity.email,
          googleSubject: identity.subject,
          emailVerifiedAt: this.clock.now(),
          locale: input.locale ?? 'vi',
        });
        await this.consents.recordDataProcessingConsent(created.id, 'SIGNUP');
        if (input.marketingConsent !== undefined) await this.consents.recordMarketingChoice(created.id, input.marketingConsent, 'SIGNUP');
        return this.issuer.issueLogin(created);
      });
    } catch (err) {
      // Google/đăng ký đồng thời cùng email: giao dịch thua đã rollback. Đọc lại và áp quy tắc của Tài khoản đã có
      // (trạng thái, subject, đồng ý), không coi request thua là đã đăng nhập.
      const winner = err instanceof ConflictError ? await this.accounts.findByGoogleSubjectOrEmail(identity.subject, identity.email) : null;
      if (!winner) throw err;
      return this.signInExisting(winner.id, identity, input);
    }
  }

  private async verify(idToken: string): Promise<VerifiedGoogle> {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (!clientId) throw new UnauthenticatedError('Google login is not configured');

    const identity = await this.google.verify(idToken, clientId);
    if (!identity?.subject || !identity.email || identity.emailVerified !== true) throw invalidGoogle();
    return { subject: identity.subject, email: identity.email, name: identity.name };
  }

  /**
   * Khoá dòng `users` rồi kiểm lại trên bản ghi vừa đọc: set-password, khoá Tài khoản, đổi email và refresh cùng
   * khoá dòng này, nên phiên không được cấp từ trạng thái đã cũ.
   */
  private signInExisting(accountId: string, identity: VerifiedGoogle, input: GoogleLoginInput): Promise<LoginResult> {
    return this.transactionRunner.run(async () => {
      const account = await this.accounts.findById(accountId, { lockForUpdate: true });
      if (!account || !this.acceptsGoogle(account, identity.subject)) throw invalidGoogle();

      const signedIn = account.status === 'ACTIVE' ? await this.linkActive(account, identity) : await this.activatePending(account, identity, input);
      await this.recordMissingMarketingChoice(account.id, input.marketingConsent);
      return this.issuer.issueLogin(signedIn);
    });
  }

  private async linkActive(account: Account, identity: VerifiedGoogle): Promise<Account> {
    if (!account.emailVerifiedAt) throw new UnauthenticatedError('Email is not verified');
    if (account.googleSubject) return account;
    return this.accounts.linkGoogle(account.id, { googleSubject: identity.subject, activate: false, emailVerifiedAt: account.emailVerifiedAt });
  }

  private async activatePending(account: Account, identity: VerifiedGoogle, input: GoogleLoginInput): Promise<Account> {
    // Chờ kích hoạt: thiếu đồng ý thì dừng trước mọi ghi (không liên kết, kích hoạt hay thu hồi link).
    const mustRecordConsent = await consentMustBeRecorded(this.consents, account.id, input.consent);
    const activated = await this.accounts.linkGoogle(account.id, {
      googleSubject: identity.subject,
      activate: true,
      // Google đã xác minh email (`email_verified`), như mở được Link kích hoạt (ADR 0022).
      emailVerifiedAt: account.emailVerifiedAt ?? this.clock.now(),
    });
    await this.emailTokens.revokeUsable(account.id, EmailTokenType.ACTIVATION);
    if (mustRecordConsent) await this.consents.recordDataProcessingConsent(account.id, 'ACCOUNT');
    return activated;
  }

  /** Tài khoản đã có chưa chọn email marketing (US-502 AC3): ghi kênh `ACCOUNT`; đã chọn thì giữ nguyên lựa chọn cũ. */
  private async recordMissingMarketingChoice(accountId: string, choice: boolean | undefined): Promise<void> {
    if (choice === undefined || (await this.consents.hasMarketingDecision(accountId))) return;
    await this.consents.recordMarketingChoice(accountId, choice, 'ACCOUNT');
  }

  /** Chỉ Khách hàng Hoạt động hoặc Chờ kích hoạt, chưa liên kết hoặc liên kết đúng subject (US-502 AC4). */
  private acceptsGoogle(account: Account, subject: string): boolean {
    if (account.role !== 'CUSTOMER' || (account.status !== 'ACTIVE' && account.status !== 'PENDING')) return false;
    return account.googleSubject === null || account.googleSubject === subject;
  }
}
