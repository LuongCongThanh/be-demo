import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RoleClaimsService } from '#src/modules/auth/services/roles/role-claims.service.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import type { Account, AccountType } from '#src/modules/auth/models/account.model.js';

export interface LoginResult {
  accessToken: string;
  rawRefreshToken: string;
  user: { id: string; email: string; fullName: string; role: AccountType; emailVerified: boolean };
}

/** Cấp access token (JWT) và refresh token cho một Tài khoản — dùng chung cho login, Google login và refresh. */
@Injectable()
export class SessionIssuerService {
  constructor(
    private readonly tokenService: TokenService,
    private readonly jwtService: JwtService,
    private readonly accessClaims: RoleClaimsService,
  ) {}

  async issueLogin(account: Account): Promise<LoginResult> {
    const accessToken = await this.signAccessToken(account);
    const rawRefreshToken = await this.tokenService.createRefreshToken(account.id);
    return {
      accessToken,
      rawRefreshToken,
      user: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        role: account.role,
        // Derive từ dữ liệu thật (không hardcode `true`): an toàn hơn nếu logic check phía caller đổi mà quên sửa dòng này.
        emailVerified: !!account.emailVerifiedAt,
      },
    };
  }

  /**
   * Sinh JWT access token. Payload chỉ chứa thông tin nhận diện + phân quyền (sub, email, role, roles[],
   * permissions[], sessionVersion) — Quyền tính ở đây (login/refresh), request sau chỉ đọc từ token, không
   * truy vấn DB. KHÔNG nhét passwordHash/refresh token/dữ liệu cá nhân (JWT payload không được mã hoá).
   */
  async signAccessToken(user: { id: string; email: string; role: AccountType; sessionVersion: number }): Promise<string> {
    const { roles, permissions } = await this.accessClaims.resolve(user);
    return this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
      roles,
      permissions,
      sessionVersion: user.sessionVersion,
    });
  }
}
