import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import type { Account, AccountType } from '#src/modules/auth/models/account.model.js';

export interface LoginResult {
  accessToken: string;
  rawRefreshToken: string;
  user: { id: string; email: string; fullName: string | null; role: AccountType; emailVerified: boolean };
}

/** Cấp access token (JWT) và refresh token cho một Tài khoản — dùng chung cho login, Google login và refresh. */
@Injectable()
export class SessionIssuerService {
  constructor(
    private readonly tokenService: TokenService,
    private readonly jwtService: JwtService,
  ) {}

  async issueLogin(account: Account): Promise<LoginResult> {
    const accessToken = this.signAccessToken(account);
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
   * Sinh JWT access token. Payload chỉ chứa thông tin nhận diện (sub, email, role, sessionVersion); không mang
   * Quyền: guard tính Quyền từ `role` mỗi request, nên đổi ma trận Quyền không phải chờ token cũ hết hạn.
   * KHÔNG nhét passwordHash/refresh token/dữ liệu cá nhân (JWT payload không được mã hoá).
   */
  signAccessToken(user: { id: string; email: string; role: AccountType; sessionVersion: number }): string {
    return this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
      sessionVersion: user.sessionVersion,
    });
  }
}
