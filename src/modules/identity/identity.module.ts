import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type ms from 'ms';
import { MailModule } from '#src/infrastructure/mail/mail.module.js';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { AuthController } from '#src/modules/identity/auth/storefront/controllers/auth.controller.js';
import { MeController } from '#src/modules/identity/auth/storefront/controllers/me.controller.js';
import { RefreshTokenCookie } from '#src/modules/identity/auth/storefront/controllers/refresh-token-cookie.js';
import { AccessClaimsService } from '#src/modules/identity/auth/application/access-claims.service.js';
import { AccountProfileService } from '#src/modules/identity/auth/application/account-profile.service.js';
import { AuthService } from '#src/modules/identity/auth/application/auth.service.js';
import { EmailVerificationService } from '#src/modules/identity/auth/application/email-verification.service.js';
import { GoogleLoginService } from '#src/modules/identity/auth/application/google-login.service.js';
import { PasswordResetService } from '#src/modules/identity/auth/application/password-reset.service.js';
import { PasswordService } from '#src/modules/identity/auth/application/password.service.js';
import { AccountRepository } from '#src/modules/identity/auth/application/ports/account.repository.js';
import { AuthTokenRepository } from '#src/modules/identity/auth/application/ports/auth-token.repository.js';
import { GoogleIdentityVerifier } from '#src/modules/identity/auth/application/ports/google-identity.verifier.js';
import { RegistrationService } from '#src/modules/identity/auth/application/registration.service.js';
import { SessionIssuer } from '#src/modules/identity/auth/application/session-issuer.service.js';
import { SessionService } from '#src/modules/identity/auth/application/session.service.js';
import { TokenService } from '#src/modules/identity/auth/application/token.service.js';
import { GoogleOAuthIdentityVerifier } from '#src/modules/identity/auth/infrastructure/google-oauth-identity.verifier.js';
import { PrismaAccountRepository } from '#src/modules/identity/auth/infrastructure/prisma-account.repository.js';
import { PrismaAuthTokenRepository } from '#src/modules/identity/auth/infrastructure/prisma-auth-token.repository.js';
import { JwtStrategy } from '#src/modules/identity/auth/presentation/jwt.strategy.js';
import { AdminStaffController } from '#src/modules/identity/internal-account/admin/controllers/admin-staff.controller.js';
import { AdminRoleController } from '#src/modules/identity/access/admin/controllers/admin-role.controller.js';
import { AccessService } from '#src/modules/identity/access/application/access.service.js';
import { AccountRoleService } from '#src/modules/identity/access/application/account-role.service.js';
import { RoleRepository } from '#src/modules/identity/access/application/ports/role.repository.js';
import { PrismaRoleRepository } from '#src/modules/identity/access/infrastructure/prisma-role.repository.js';
import { InternalAccountService } from '#src/modules/identity/internal-account/application/internal-account.service.js';
import { PasswordHasher } from '#src/modules/identity/internal-account/application/ports/password-hasher.js';
import { StaffAccountRepository } from '#src/modules/identity/internal-account/application/ports/staff-account.repository.js';
import { PrismaStaffAccountRepository } from '#src/modules/identity/internal-account/infrastructure/prisma-staff-account.repository.js';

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
  controllers: [AuthController, MeController, AdminStaffController, AdminRoleController],
  providers: [
    RegistrationService,
    EmailVerificationService,
    AccessClaimsService,
    SessionService,
    SessionIssuer,
    GoogleLoginService,
    PasswordResetService,
    AccountProfileService,
    AuthService,
    PasswordService,
    TokenService,
    RefreshTokenCookie,
    JwtStrategy,
    PrismaAccountRepository,
    PrismaAuthTokenRepository,
    GoogleOAuthIdentityVerifier,
    { provide: AccountRepository, useExisting: PrismaAccountRepository },
    { provide: AuthTokenRepository, useExisting: PrismaAuthTokenRepository },
    { provide: GoogleIdentityVerifier, useExisting: GoogleOAuthIdentityVerifier },
    AccessService,
    AccountRoleService,
    InternalAccountService,
    PrismaRoleRepository,
    PrismaStaffAccountRepository,
    { provide: RoleRepository, useExisting: PrismaRoleRepository },
    { provide: StaffAccountRepository, useExisting: PrismaStaffAccountRepository },
    // Một chỗ băm argon2 duy nhất: `PasswordService` của auth thoả hợp đồng `PasswordHasher` của internal-account.
    { provide: PasswordHasher, useExisting: PasswordService },
  ],
  exports: [PassportModule, AccessService, InternalAccountService],
})
export class IdentityModule {}
