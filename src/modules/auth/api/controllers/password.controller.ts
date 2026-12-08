import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { ForgotPasswordDto } from '#src/modules/auth/api/dto/forgot-password.dto.js';
import { MessageResponseDto } from '#src/modules/auth/api/dto/message-response.dto.js';
import { ResetPasswordDto } from '#src/modules/auth/api/dto/reset-password.dto.js';
import { EmailThrottlerGuard } from '#src/modules/auth/api/guards/email-throttler.guard.js';
import { PasswordResetService } from '#src/modules/auth/services/password/password-reset.service.js';

/** Quên và đặt lại mật khẩu (`/auth/forgot-password`, `/auth/reset-password`), dùng chung cho hai bề mặt. */
@ApiTags(API_TAGS.STOREFRONT_AUTH.name)
@Controller('auth')
export class PasswordController {
  constructor(private readonly passwordResetService: PasswordResetService) {}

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
}
