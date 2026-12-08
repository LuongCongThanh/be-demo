import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type ms from 'ms';
import { MailModule } from '#src/infrastructure/mail/mail.module.js';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { AdminRoleController } from '#src/modules/auth/admin/controllers/admin-role.controller.js';
import { RoleClaimsService } from '#src/modules/auth/services/roles/role-claims.service.js';
import { RoleService } from '#src/modules/auth/services/roles/role.service.js';
import { RoleAssignmentService } from '#src/modules/auth/services/roles/role-assignment.service.js';
import { AuthService } from '#src/modules/auth/services/auth.service.js';
import { CurrentAccountService } from '#src/modules/auth/services/login/current-account.service.js';
import { EmailVerificationService } from '#src/modules/auth/services/signup/email-verification.service.js';
import { GoogleLoginService } from '#src/modules/auth/services/login/google-login.service.js';
import { PasswordResetService } from '#src/modules/auth/services/password/password-reset.service.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { GoogleIdentityVerifier } from '#src/modules/auth/services/contracts/google-identity.verifier.js';
import { RoleRepository } from '#src/modules/auth/services/contracts/role.repository.js';
import { RegistrationService } from '#src/modules/auth/services/signup/registration.service.js';
import { SessionIssuerService } from '#src/modules/auth/services/login/session-issuer.service.js';
import { SessionService } from '#src/modules/auth/services/login/session.service.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import { GoogleOAuthIdentityVerifier } from '#src/modules/auth/data/google/google-oauth-identity.verifier.js';
import { PrismaAccountRepository } from '#src/modules/auth/data/prisma/prisma-account.repository.js';
import { PrismaAuthTokenRepository } from '#src/modules/auth/data/prisma/prisma-auth-token.repository.js';
import { PrismaRoleRepository } from '#src/modules/auth/data/prisma/prisma-role.repository.js';
import { AuthController } from '#src/modules/auth/api/controllers/auth.controller.js';
import { PasswordController } from '#src/modules/auth/api/controllers/password.controller.js';
import { JwtStrategy } from '#src/modules/auth/api/guards/jwt.strategy.js';
import { RefreshTokenCookie } from '#src/modules/auth/api/controllers/refresh-token-cookie.util.js';

/**
 * Xác thực và phân quyền cho cả storefront lẫn back-office (một bộ API `/auth/*`): đăng ký, đăng nhập,
 * Google, Phiên đăng nhập, token gửi qua email, Vai trò và Quyền. Sở hữu các cột đăng nhập của `users`.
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
  controllers: [AuthController, PasswordController, AdminRoleController],
  providers: [
    AuthService,
    RegistrationService,
    EmailVerificationService,
    RoleClaimsService,
    SessionService,
    SessionIssuerService,
    GoogleLoginService,
    PasswordResetService,
    CurrentAccountService,
    PasswordService,
    TokenService,
    RefreshTokenCookie,
    JwtStrategy,
    RoleService,
    RoleAssignmentService,
    PrismaAccountRepository,
    PrismaAuthTokenRepository,
    PrismaRoleRepository,
    GoogleOAuthIdentityVerifier,
    { provide: AccountRepository, useExisting: PrismaAccountRepository },
    { provide: AuthTokenRepository, useExisting: PrismaAuthTokenRepository },
    { provide: RoleRepository, useExisting: PrismaRoleRepository },
    { provide: GoogleIdentityVerifier, useExisting: GoogleOAuthIdentityVerifier },
  ],
  // PassportModule: module khác dùng guard JWT (`@Authorize`) qua strategy 'jwt' đăng ký ở đây.
  exports: [PassportModule, AuthService],
})
export class AuthModule {}
