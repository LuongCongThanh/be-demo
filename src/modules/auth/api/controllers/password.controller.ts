import { Body, Controller, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ForgotPasswordDto } from '#src/modules/auth/api/dto/forgot-password.dto.js';
import { LoginResponseDto } from '#src/modules/auth/api/dto/login-response.dto.js';
import { SetPasswordDto } from '#src/modules/auth/api/dto/set-password.dto.js';
import { RefreshTokenCookie } from '#src/modules/auth/utils/refresh-token-cookie.util.js';
import { SetPasswordService } from '#src/modules/auth/services/email-link/set-password.service.js';
import { MessageResponseDto } from '#src/modules/auth/api/dto/message-response.dto.js';
import { EmailThrottlerGuard } from '#src/modules/auth/api/guards/email-throttler.guard.js';
import { PasswordResetService } from '#src/modules/auth/services/password/password-reset.service.js';
import { ApiRateLimitStoreUnavailable } from '#src/infrastructure/rate-limit/api-rate-limit-store-unavailable.decorator.js';

/** Quên mật khẩu và đặt mật khẩu bằng link email (`/auth/forgot-password`, `/auth/set-password`), dùng chung cho hai bề mặt. */
@ApiTags(API_TAGS.STOREFRONT_AUTH.name)
@Controller('auth')
export class PasswordController {
  constructor(
    private readonly passwordResetService: PasswordResetService,
    private readonly setPasswordService: SetPasswordService,
    private readonly refreshCookie: RefreshTokenCookie,
  ) {}

  @UseGuards(EmailThrottlerGuard)
  @Post('forgot-password')
  @ApiRateLimitStoreUnavailable()
  @HttpCode(HttpStatus.OK)
  // operationId giữ nguyên như khi route còn ở AuthController: client sinh từ OpenAPI không phải đổi tên hàm.
  @ApiOperation({ summary: 'Request a password reset email', operationId: 'AuthController_forgotPassword_v1' })
  @ApiOkResponse({ type: MessageResponseDto, description: 'A password reset or activation link has been sent (if applicable)' })
  @ApiErrorResponses([400, 'Invalid input'])
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<MessageResponseDto> {
    return this.passwordResetService.forgotPassword(dto);
  }

  // Cùng mức throttle với login: route này cấp phiên.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('set-password')
  @ApiRateLimitStoreUnavailable()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set the password with a one-time email link (activation or reset) and sign in (refresh token is set as an HttpOnly cookie)',
  })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses([
    400,
    'Invalid input; `code: invalid_link` when the link is wrong, used, expired, replaced, or not valid for the account; ' +
      '`code: consent_required` when an activation link needs `consent=true` (link left unused)',
  ])
  async setPassword(@Body() dto: SetPasswordDto, @Res({ passthrough: true }) response: Response): Promise<LoginResponseDto> {
    const { accessToken, rawRefreshToken, user } = await this.setPasswordService.setPassword(dto);
    this.refreshCookie.set(response, rawRefreshToken);
    return { accessToken, user };
  }
}
