import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { GoogleIdentityVerifier } from '#src/modules/auth/services/contracts/google-identity.verifier.js';
import { SessionIssuerService, type LoginResult } from '#src/modules/auth/services/login/session-issuer.service.js';
import { ClientSurface } from '#src/modules/auth/models/client-surface.js';

@Injectable()
export class GoogleLoginService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly google: GoogleIdentityVerifier,
    private readonly passwordService: PasswordService,
    private readonly issuer: SessionIssuerService,
    private readonly config: ConfigService,
  ) {}

  async googleLogin(idToken: string, surface: ClientSurface): Promise<LoginResult> {
    // Back-office không có đăng nhập Google (US-1202 AC3): từ chối trước khi
    // xác minh idToken; không có bí mật nào để lộ nên không cần cân thời gian.
    if (surface === ClientSurface.BACKOFFICE) throw new UnauthenticatedError('Invalid Google credentials');

    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (!clientId) throw new UnauthenticatedError('Google login is not configured');

    const identity = await this.google.verify(idToken, clientId);
    if (!identity?.subject || !identity.email || identity.emailVerified !== true) {
      throw new UnauthenticatedError('Invalid Google credentials');
    }

    let user = await this.accounts.findByGoogleSubjectOrEmail(identity.subject, identity.email);

    if (!user) {
      const randomPassword = await this.passwordService.hash(`Google-${identity.subject}-${randomUUID()}`);
      user = await this.accounts.createCustomer({
        email: identity.email,
        passwordHash: randomPassword,
        fullName: identity.name ?? identity.email,
        phone: '0000000000',
        emailVerifiedAt: new Date(),
        googleSubject: identity.subject,
      });
    } else {
      if (user.role !== 'CUSTOMER' || user.status !== 'ACTIVE') {
        throw new UnauthenticatedError('Invalid Google credentials');
      }
      if (!user.emailVerifiedAt) {
        throw new UnauthenticatedError('Email is not verified');
      }
      if (user.googleSubject && user.googleSubject !== identity.subject) {
        throw new UnauthenticatedError('Invalid Google credentials');
      }
      if (!user.googleSubject) {
        user = await this.accounts.linkGoogleSubject(user.id, identity.subject);
      }
    }

    return this.issuer.issueLogin(user);
  }
}
