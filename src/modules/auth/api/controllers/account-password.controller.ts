import { Body, Controller, HttpCode, HttpStatus, Put, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { ChangePasswordDto } from '#src/modules/auth/api/dto/change-password.dto.js';
import { LoginResponseDto } from '#src/modules/auth/api/dto/login-response.dto.js';
import { ChangePasswordService } from '#src/modules/auth/services/password/change-password.service.js';
import { RefreshTokenCookie } from '#src/modules/auth/utils/refresh-token-cookie.util.js';
import { ApiRateLimitStoreUnavailable } from '#src/infrastructure/rate-limit/api-rate-limit-store-unavailable.decorator.js';

/**
 * Đổi mật khẩu khi đang đăng nhập (`PUT /me/password`), mọi loại Tài khoản. Route thuộc `auth` dù nằm dưới `/me`
 * (auth.md §4.2): `user-profile` sở hữu `GET`/`PATCH /me`.
 */
@ApiTags(API_TAGS.STOREFRONT_AUTH.name)
@Controller('me')
export class AccountPasswordController {
  constructor(
    private readonly changePasswordService: ChangePasswordService,
    private readonly refreshCookie: RefreshTokenCookie,
  ) {}

  // Cùng mức throttle với login: route này kiểm mật khẩu và cấp phiên.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Authorize()
  @Put('password')
  @ApiRateLimitStoreUnavailable()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Change the password of the signed-in account: every other session ends and this browser gets a new token pair ' +
      '(refresh token as an HttpOnly cookie)',
  })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses(
    [
      400,
      'Invalid input; `code: current_password_incorrect` when the current password is wrong; `code: password_not_set` when the account has no password yet (use forgot password)',
    ],
    [401, 'Not signed in, or the session ended meanwhile (logout-all, password reset, disabled)'],
  )
  async changePassword(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponseDto> {
    const {
      accessToken,
      rawRefreshToken,
      user: account,
    } = await this.changePasswordService.changePassword({ accountId: user.sub, sessionVersion: user.sessionVersion }, dto);
    // Sau commit: lỗi trong giao dịch giữ nguyên mật khẩu và phiên, không gửi cookie nào.
    this.refreshCookie.set(response, rawRefreshToken);
    return { accessToken, user: account };
  }
}
