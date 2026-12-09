import { Body, Controller, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ForgotPasswordDto } from '#src/modules/auth/api/dto/forgot-password.dto.js';
import { LoginResponseDto } from '#src/modules/auth/api/dto/login-response.dto.js';
import { SetPasswordDto } from '#src/modules/auth/api/dto/set-password.dto.js';
import { RefreshTokenCookie } from '#src/modules/auth/api/controllers/refresh-token-cookie.util.js';
import { SetPasswordService } from '#src/modules/auth/services/email-link/set-password.service.js';
import { MessageResponseDto } from '#src/modules/auth/api/dto/message-response.dto.js';
import { ResetPasswordDto } from '#src/modules/auth/api/dto/reset-password.dto.js';
import { EmailThrottlerGuard } from '#src/modules/auth/api/guards/email-throttler.guard.js';
import { PasswordResetService } from '#src/modules/auth/services/password/password-reset.service.js';

/**
 * Quên, đặt lại và đặt mật khẩu bằng link (`/auth/forgot-password`, `/auth/reset-password`, `/auth/set-password`),
 * dùng chung cho hai bề mặt. Ticket 103 gỡ `reset-password` khi chuyển quên mật khẩu sang `set-password`.
 */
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
  @HttpCode(HttpStatus.OK)
  // operationId giữ nguyên như khi route còn ở AuthController: client sinh từ OpenAPI không phải đổi tên hàm.
  @ApiOperation({ summary: 'Request a password reset email', operationId: 'AuthController_forgotPassword_v1' })
  @ApiOkResponse({ type: MessageResponseDto, description: 'A password reset email has been sent (if applicable)' })
  @ApiErrorResponses([400, 'Invalid input'])
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<MessageResponseDto> {
    return this.passwordResetService.forgotPassword(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using the token received by email', operationId: 'AuthController_resetPassword_v1' })
  @ApiOkResponse({ type: MessageResponseDto, description: 'Password has been reset' })
  @ApiErrorResponses([400, 'Invalid, expired, or already-used token; or invalid input'])
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<MessageResponseDto> {
    return this.passwordResetService.resetPassword(dto);
  }

  // Cùng mức throttle với login: route này cấp phiên.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('set-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set the password with a one-time email link (activation or reset) and sign in (refresh token is set as an HttpOnly cookie)',
  })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses([400, 'Invalid input; or `code: invalid_link` when the link is wrong, used, expired, replaced, or not valid for the account'])
  async setPassword(@Body() dto: SetPasswordDto, @Res({ passthrough: true }) response: Response): Promise<LoginResponseDto> {
    const { accessToken, rawRefreshToken, user } = await this.setPasswordService.setPassword(dto);
    this.refreshCookie.set(response, rawRefreshToken);
    return { accessToken, user };
  }
}
