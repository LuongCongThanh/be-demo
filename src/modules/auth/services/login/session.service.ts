import { Injectable } from '@nestjs/common';
import { UnauthenticatedError } from '#src/common/errors/business-errors.js';
import { PasswordService } from '#src/modules/auth/services/password/password.service.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';
import { AuthTokenRepository } from '#src/modules/auth/services/contracts/auth-token.repository.js';
import { SessionIssuerService, type LoginResult } from '#src/modules/auth/services/login/session-issuer.service.js';
import { TokenService } from '#src/modules/auth/services/token.service.js';
import { surfaceAcceptsAccountType, type ClientSurface } from '#src/modules/auth/models/client-surface.js';

export type { LoginResult };

export interface RefreshTokenResult {
  accessToken: string;
  newRawRefreshToken: string;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly tokens: AuthTokenRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly issuer: SessionIssuerService,
  ) {}

  async login(input: { email: string; password: string }, surface: ClientSurface): Promise<LoginResult> {
    const user = await this.accounts.findByEmail(input.email);

    // Không tồn tại → lỗi generic, KHÔNG phân biệt với sai password (chống
    // enumeration, xem 05-login.md).
    if (!user) {
      throw new UnauthenticatedError('Invalid email or password');
    }

    // Không khoá Tài khoản sau nhiều lần sai (BR-AUTH-07, ADR 0022): chống dò
    // mật khẩu chỉ bằng rate limit theo IP của POST /auth/login.
    const passwordValid = await this.passwordService.verify(user.passwordHash, input.password);
    if (!passwordValid) {
      throw new UnauthenticatedError('Invalid email or password');
    }
    // Kiểm tra CẢ HAI trục trạng thái (quyết định #15) — SAU khi đã xác nhận
    // password đúng, để không lộ thêm thông tin cho kẻ đoán sai password.
    // Lỗi chung, giống sai mật khẩu: không lộ việc tài khoản (vd. Staff đã
    // nghỉ việc) tồn tại nhưng bị vô hiệu hoá.
    // Sai bề mặt (BR-AUTH-08) kiểm cùng chỗ với DISABLED: cùng lỗi, cùng thời
    // điểm so mật khẩu, nên phản hồi không lộ loại Tài khoản.
    if (user.status === 'DISABLED' || !surfaceAcceptsAccountType(surface, user.role)) {
      throw new UnauthenticatedError('Invalid email or password');
    }
    if (!user.emailVerifiedAt) {
      throw new UnauthenticatedError('Email is not verified');
    }

    return this.issuer.issueLogin(user);
  }

  async refreshToken(rawRefreshToken: string | undefined): Promise<RefreshTokenResult> {
    if (!rawRefreshToken) {
      throw new UnauthenticatedError('Missing refresh token');
    }

    const tokenHash = this.tokenService.hashRawToken(rawRefreshToken);
    const record = await this.tokens.findRefreshSession(tokenHash);

    if (!record) {
      throw new UnauthenticatedError('Invalid refresh token');
    }

    // Reuse detection (quyết định #3): revokedAt != null nghĩa là token này
    // đã bị rotation trước đó — ai đó đang dùng lại 1 bản sao cũ, dấu hiệu
    // rõ ràng token đã lộ. Revoke TOÀN BỘ session của user, không chỉ token
    // này, buộc login lại ở mọi thiết bị.
    if (record.revokedAt) {
      return this.revokeAllSessionsAsReuseDetected(record.userId);
    }

    if (record.expiresAt < new Date()) {
      throw new UnauthenticatedError('Refresh token has expired');
    }

    // Disable đã thu hồi refresh token trong cùng transaction; check này là
    // lưới an toàn nếu có token nào lọt (vd. tạo đồng thời với lúc disable).
    if (record.user.status === 'DISABLED') {
      throw new UnauthenticatedError('Invalid refresh token');
    }

    // Rotation: "claim" quyền xoay vòng bằng conditional update, đóng race
    // window giữa find ở trên và update này. Chỉ request nào update trúng
    // đúng 1 dòng (revokedAt vẫn còn null tại thời điểm ghi) mới thắng và
    // được cấp token mới; request thua coi như gặp reuse.
    const claimed = await this.tokens.claimRefreshToken(record.id);
    if (!claimed) {
      // Thua race: 1 request khác đã claim token này trước — từ góc nhìn
      // của request này, token đã bị "dùng" bởi ai đó khác, coi như reuse.
      return this.revokeAllSessionsAsReuseDetected(record.userId);
    }

    const newRawRefreshToken = await this.tokenService.createRefreshToken(record.userId);
    const accessToken = this.issuer.signAccessToken(record.user);

    return { accessToken, newRawRefreshToken };
  }

  // Revoke TOÀN BỘ session của user (không chỉ 1 token) rồi reject —
  // dùng chung cho cả 2 tình huống được coi là reuse: token có revokedAt
  // != null thật sự, và thua race khi claim quyền rotation (quyết định #3).
  private async revokeAllSessionsAsReuseDetected(userId: string): Promise<never> {
    await this.tokens.revokeRefreshTokensOf([userId]);
    throw new UnauthenticatedError('Refresh token has been revoked — all login sessions have been logged out for security reasons');
  }

  async logout(rawRefreshToken: string): Promise<void> {
    // Revoke đúng 1 refresh token (nếu tồn tại và chưa revoke) — không throw
    // lỗi nếu không tìm thấy, để tránh lộ thông tin token có hợp lệ hay không.
    await this.tokens.revokeRefreshToken(this.tokenService.hashRawToken(rawRefreshToken));
  }

  async logoutAll(userId: string): Promise<void> {
    await this.tokens.revokeRefreshTokensOf([userId]);
  }
}
