import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import ms from 'ms';

// Phải khớp đúng path prefix route auth thực tế của app (với API versioning,
// route thật là '/api/v1/auth'). Dùng chung cho mọi nơi set/clear cookie
// refresh token (login, refresh, logout) để không copy-paste path này rải rác
// và dễ lệch nhau.
const REFRESH_TOKEN_COOKIE_PATH = '/api/v1/auth';

/** Đọc/ghi/xoá cookie HttpOnly chứa refresh token. */
@Injectable()
export class RefreshTokenCookie {
  constructor(private readonly config: ConfigService) {}

  read(request: Request): string | undefined {
    return request.cookies?.[this.cookieName()] as string | undefined;
  }

  set(response: Response, rawRefreshToken: string): void {
    response.cookie(this.cookieName(), rawRefreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: REFRESH_TOKEN_COOKIE_PATH,
      maxAge: ms(this.config.get<string>('REFRESH_TOKEN_TTL', '7d') as ms.StringValue),
    });
  }

  // `path` PHẢI khớp chính xác với path đã dùng lúc `set()` — xem concept box trong 09-logout.md.
  clear(response: Response): void {
    response.clearCookie(this.cookieName(), { path: REFRESH_TOKEN_COOKIE_PATH });
  }

  private cookieName(): string {
    return this.config.get<string>('REFRESH_TOKEN_COOKIE_NAME', 'refresh_token');
  }
}
