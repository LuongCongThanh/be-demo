import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type ms from 'ms';
import { MailModule } from '#src/infrastructure/mail/mail.module.js';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { AccountLifecycleService } from '#src/modules/auth/services/account/account-lifecycle.service.js';
import { AccountDisablementRepository } from '#src/modules/auth/services/contracts/account-disablement.repository.js';
import { PrismaAccountDisablementRepository } from '#src/modules/auth/data/prisma/prisma-account-disablement.repository.js';
import { ChangePasswordService } from '#src/modules/auth/services/password/change-password.service.js';
import { GoogleLoginService } from '#src/modules/auth/services/login/google-login.service.js';
import { PasswordResetService } from '#src/modules/auth/services/password/password-reset.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { EmailLinkService } from '#src/modules/auth/services/email-link/email-link.service.js';
import { SetPasswordService } from '#src/modules/auth/services/email-link/set-password.service.js';
import { EmailTokenRepository } from '#src/modules/auth/services/contracts/email-token.repository.js';
import { PrismaEmailTokenRepository } from '#src/modules/auth/data/prisma/prisma-email-token.repository.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { GoogleIdentityVerifier } from '#src/modules/auth/services/contracts/google-identity.verifier.js';
import { RegistrationService } from '#src/modules/auth/services/signup/registration.service.js';
import { SessionIssuerService } from '#src/modules/auth/services/login/session-issuer.service.js';
import { SessionService } from '#src/modules/auth/services/login/session.service.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import { GoogleOAuthIdentityVerifier } from '#src/modules/auth/data/google/google-oauth-identity.verifier.js';
import { PrismaAccountRepository } from '#src/modules/auth/data/prisma/prisma-account.repository.js';
import { PrismaAuthTokenRepository } from '#src/modules/auth/data/prisma/prisma-auth-token.repository.js';
import { AuthController } from '#src/modules/auth/api/controllers/auth.controller.js';
import { PasswordController } from '#src/modules/auth/api/controllers/password.controller.js';
import { AccountPasswordController } from '#src/modules/auth/api/controllers/account-password.controller.js';
import { JwtStrategy } from '#src/modules/auth/api/guards/jwt.strategy.js';
import { RefreshTokenCookie } from '#src/modules/auth/utils/refresh-token-cookie.util.js';

/**
 * Xác thực và phân quyền cho cả storefront lẫn back-office (một bộ API `/auth/*`): đăng ký, đăng nhập,
 * Google, Phiên đăng nhập, token gửi qua email. Quyền là hằng số theo loại Tài khoản (`src/security/contracts`). Sở hữu các cột đăng nhập của `users`.
 */
@Module({
  imports: [
    MailModule,
    AuditModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_ACCESS_SECRET');
        // Fail fast lúc app boot thay vì để JwtService.sign()/verify() lỗi
        // khó hiểu ở request đầu tiên nếu env thiếu secret.
        if (!secret) {
          throw new Error('JWT_ACCESS_SECRET is not set — required to sign/verify access tokens');
        }
        return {
          secret,
          signOptions: { expiresIn: config.get<string>('JWT_ACCESS_TTL', '15m') as ms.StringValue },
        };
      },
    }),
  ],
  controllers: [AuthController, PasswordController, AccountPasswordController],
  providers: [
    AuthService,
    AccountLifecycleService,
    RegistrationService,
    SessionService,
    SessionIssuerService,
    GoogleLoginService,
    PasswordResetService,
    EmailLinkService,
    SetPasswordService,
    ChangePasswordService,
    PasswordService,
    TokenService,
    RefreshTokenCookie,
    JwtStrategy,
    PrismaAccountRepository,
    PrismaAuthTokenRepository,
    PrismaEmailTokenRepository,
    PrismaAccountDisablementRepository,
    GoogleOAuthIdentityVerifier,
    { provide: AccountRepository, useExisting: PrismaAccountRepository },
    { provide: AuthTokenRepository, useExisting: PrismaAuthTokenRepository },
    { provide: EmailTokenRepository, useExisting: PrismaEmailTokenRepository },
    { provide: AccountDisablementRepository, useExisting: PrismaAccountDisablementRepository },
    { provide: GoogleIdentityVerifier, useExisting: GoogleOAuthIdentityVerifier },
  ],
  // PassportModule: module khác dùng guard JWT (`@Authorize`) qua strategy 'jwt' đăng ký ở đây.
  exports: [PassportModule, AuthService],
})
export class AuthModule {}
