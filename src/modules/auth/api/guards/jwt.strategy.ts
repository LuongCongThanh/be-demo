import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { AccountRepository } from '#src/modules/auth/services/contracts/account.repository.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly accounts: AccountRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false, // để Passport tự trả 401 khi token hết hạn
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  /**
   * Được Passport gọi SAU KHI đã verify chữ ký + hạn JWT thành công. Kiểm
   * tra thêm sessionVersion khớp DB hiện tại — nếu user bị đổi
   * role/status sau khi token được cấp, sessionVersion trong DB tăng
   * lên và token cũ (mang version cũ) bị reject ngay, không cần chờ hết
   * hạn (Mục 13). Fail closed: không tìm thấy user, lệch version, payload
   * thiếu `role`, hoặc Tài khoản không còn `ACTIVE` → 401.
   */
  async validate(payload: JwtPayload): Promise<JwtPayload> {
    const user = await this.accounts.findSessionState(payload.sub);
    if (!user || user.status !== 'ACTIVE' || user.sessionVersion !== payload.sessionVersion || user.role !== payload.role) {
      throw new UnauthorizedException();
    }
    return payload;
  }
}
