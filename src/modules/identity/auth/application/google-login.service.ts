import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { PasswordService } from '#src/modules/identity/auth/application/password.service.js';
import { AccountRepository } from '#src/modules/identity/auth/application/ports/account.repository.js';
import { GoogleIdentityVerifier } from '#src/modules/identity/auth/application/ports/google-identity.verifier.js';
import { SessionIssuer, type LoginResult } from '#src/modules/identity/auth/application/session-issuer.service.js';

@Injectable()
export class GoogleLoginService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly google: GoogleIdentityVerifier,
    private readonly passwordService: PasswordService,
    private readonly issuer: SessionIssuer,
    private readonly config: ConfigService,
  ) {}

  async googleLogin(idToken: string): Promise<LoginResult> {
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
