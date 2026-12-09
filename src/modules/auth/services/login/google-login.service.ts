import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConflictError, UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { ConsentEvidence } from '#src/modules/auth/services/contracts/consent-evidence.port.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import { GoogleIdentityVerifier } from '#src/modules/auth/services/contracts/google-identity.verifier.js';
import { SessionIssuerService, type LoginResult } from '#src/modules/auth/services/login/session-issuer.service.js';
import { requireConsent, requireConsentUnlessRecorded } from '#src/modules/auth/services/require-consent.util.js';
import type { Account } from '#src/modules/auth/models/account.model.js';
import { ClientSurface } from '#src/modules/auth/models/client-surface.js';
import { EmailTokenType } from '#src/modules/auth/models/email-token.model.js';

export interface GoogleLoginInput {
  idToken: string;
  /** Chỉ cần khi tạo Tài khoản mới hoặc kích hoạt Tài khoản chưa có Bằng chứng đồng ý (`consent_required`). */
  consent?: boolean;
  policyVersion?: string;
  /** Ngôn ngữ storefront khi tạo Tài khoản mới; mặc định `vi`. */
  locale?: 'vi' | 'en';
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
  ) {}

  async googleLogin(input: GoogleLoginInput, surface: ClientSurface): Promise<LoginResult> {
    // Back-office không có đăng nhập Google (US-1202 AC3): từ chối trước khi
    // xác minh idToken; không có bí mật nào để lộ nên không cần cân thời gian.
    if (surface === ClientSurface.BACKOFFICE) throw invalidGoogle();
    const identity = await this.verify(input.idToken);

    const existing = await this.accounts.findByGoogleSubjectOrEmail(identity.subject, identity.email);
    if (existing) return this.signInExisting(existing.id, identity, input);

    const policyVersion = requireConsent(this.consents, input.consent, input.policyVersion);
    try {
      return await this.transactionRunner.run(async () => {
        const created = await this.accounts.createGoogleCustomer({
          email: identity.email,
          fullName: identity.name ?? identity.email,
          googleSubject: identity.subject,
          emailVerifiedAt: new Date(),
          locale: input.locale ?? 'vi',
        });
        await this.consents.recordDataProcessingConsent(created.id, policyVersion, 'SIGNUP');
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

      if (account.status === 'ACTIVE') {
        if (!account.emailVerifiedAt) throw new UnauthenticatedError('Email is not verified');
        if (account.googleSubject) return this.issuer.issueLogin(account);
        const linked = await this.accounts.linkGoogle(account.id, {
          googleSubject: identity.subject,
          activate: false,
          emailVerifiedAt: account.emailVerifiedAt,
        });
        return this.issuer.issueLogin(linked);
      }

      // Chờ kích hoạt: thiếu đồng ý thì dừng trước mọi ghi (không liên kết, kích hoạt hay thu hồi link).
      const consentToRecord = await requireConsentUnlessRecorded(this.consents, account.id, input.consent, input.policyVersion);
      const activated = await this.accounts.linkGoogle(account.id, {
        googleSubject: identity.subject,
        activate: true,
        // Google đã xác minh email (`email_verified`), như mở được Link kích hoạt (ADR 0022).
        emailVerifiedAt: account.emailVerifiedAt ?? new Date(),
      });
      await this.emailTokens.revokeUsable(account.id, EmailTokenType.ACTIVATION);
      if (consentToRecord) await this.consents.recordDataProcessingConsent(account.id, consentToRecord, 'ACCOUNT');
      return this.issuer.issueLogin(activated);
    });
  }

  /** Chỉ Khách hàng Hoạt động hoặc Chờ kích hoạt, chưa liên kết hoặc liên kết đúng subject (US-502 AC4). */
  private acceptsGoogle(account: Account, subject: string): boolean {
    if (account.role !== 'CUSTOMER' || (account.status !== 'ACTIVE' && account.status !== 'PENDING')) return false;
    return account.googleSubject === null || account.googleSubject === subject;
  }
}
