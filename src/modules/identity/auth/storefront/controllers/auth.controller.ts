import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { EmailThrottlerGuard } from '#src/modules/identity/auth/storefront/guards/email-throttler.guard.js';
import { ResendVerificationDto } from '#src/modules/identity/auth/storefront/dto/resend-verification.dto.js';
import { ForgotPasswordDto } from '#src/modules/identity/auth/storefront/dto/forgot-password.dto.js';
import { ResetPasswordDto } from '#src/modules/identity/auth/storefront/dto/reset-password.dto.js';
import { VerifyEmailDto } from '#src/modules/identity/auth/storefront/dto/verify-email.dto.js';
import { LoginDto } from '#src/modules/identity/auth/storefront/dto/login.dto.js';
import { LoginResponseDto } from '#src/modules/identity/auth/storefront/dto/login-response.dto.js';
import { RefreshResponseDto } from '#src/modules/identity/auth/storefront/dto/refresh-response.dto.js';
import { MeResponseDto } from '#src/modules/identity/auth/storefront/dto/auth-user-response.dto.js';
import { MessageResponseDto } from '#src/modules/identity/auth/storefront/dto/message-response.dto.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { RegistrationService } from '#src/modules/identity/auth/application/registration.service.js';
import { EmailVerificationService } from '#src/modules/identity/auth/application/email-verification.service.js';
import { GoogleLoginService } from '#src/modules/identity/auth/application/google-login.service.js';
import { RefreshTokenCookie } from '#src/modules/identity/auth/storefront/controllers/refresh-token-cookie.js';
import { SessionService } from '#src/modules/identity/auth/application/session.service.js';
import { PasswordResetService } from '#src/modules/identity/auth/application/password-reset.service.js';
import { AccountProfileService } from '#src/modules/identity/auth/application/account-profile.service.js';
import { RegisterDto } from '#src/modules/identity/auth/storefront/dto/register.dto.js';
import { RegisterResponseDto } from '#src/modules/identity/auth/storefront/dto/register-response.dto.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { GoogleLoginDto } from '#src/modules/identity/auth/storefront/dto/google-login.dto.js';

// Mức throttle mặc định (20 request/phút) cho các route không cần siết chặt
// hơn mức global — dùng chung để đổi 1 chỗ thay vì lặp lại object này ở từng
// `@Throttle()` (register, verify-email, refresh).
const DEFAULT_THROTTLE = { default: { limit: 20, ttl: 60_000 } };

@ApiTags(API_TAGS.STOREFRONT_AUTH.name)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registrationService: RegistrationService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly sessionService: SessionService,
    private readonly googleLoginService: GoogleLoginService,
    private readonly passwordResetService: PasswordResetService,
    private readonly accountProfileService: AccountProfileService,
    private readonly refreshCookie: RefreshTokenCookie,
  ) {}

  @Throttle(DEFAULT_THROTTLE)
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new CUSTOMER account' })
  @ApiCreatedResponse({ type: RegisterResponseDto })
  @ApiErrorResponses([409, 'Email already exists'], [400, 'Invalid input'])
  async register(@Body() dto: RegisterDto): Promise<RegisterResponseDto> {
    return this.registrationService.register(dto);
  }

  @Throttle(DEFAULT_THROTTLE)
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email address using the 6-digit code sent by email' })
  @ApiOkResponse({ type: MessageResponseDto, description: 'Email verified successfully' })
  @ApiErrorResponses(
    [404, 'Invalid email or code'],
    [400, 'Invalid input, code already used or expired, or too many attempts'],
  )
  async verifyEmail(@Body() dto: VerifyEmailDto): Promise<MessageResponseDto> {
    return this.emailVerificationService.verifyEmail(dto);
  }

  @UseGuards(EmailThrottlerGuard)
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend the email verification code' })
  @ApiOkResponse({ type: MessageResponseDto, description: 'A new verification email has been sent (if applicable)' })
  @ApiErrorResponses([400, 'Invalid input'])
  async resendVerification(@Body() dto: ResendVerificationDto): Promise<MessageResponseDto> {
    return this.emailVerificationService.resendVerification(dto);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and receive an access token (refresh token is set as an HttpOnly cookie)' })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses([400, 'Invalid input'], [401, 'Invalid credentials, account locked, or email not verified'])
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) response: Response): Promise<LoginResponseDto> {
    const { accessToken, rawRefreshToken, user } = await this.sessionService.login(dto);

    this.refreshCookie.set(response, rawRefreshToken);

    return { accessToken, user };
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in or create a Customer using a Google ID token' })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses([401, 'Invalid or unverified Google credentials'])
  async googleLogin(
    @Body() dto: GoogleLoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponseDto> {
    const { accessToken, rawRefreshToken, user } = await this.googleLoginService.googleLogin(dto.idToken);
    this.refreshCookie.set(response, rawRefreshToken);
    return { accessToken, user };
  }

  // Route này KHÔNG có JwtAuthGuard — cố ý, vì lúc gọi /auth/refresh access
  // token cũ thường đã hết hạn (đó chính là lý do cần refresh). Route tự xác
  // thực bằng refresh token đọc từ cookie, không phụ thuộc access token.
  @Throttle(DEFAULT_THROTTLE)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate the refresh token cookie and issue a new access token' })
  @ApiOkResponse({ type: RefreshResponseDto })
  @ApiErrorResponses([401, 'Missing, invalid, expired, or reused refresh token'])
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<RefreshResponseDto> {
    const rawRefreshToken = this.refreshCookie.read(request);

    const { accessToken, newRawRefreshToken } = await this.sessionService.refreshToken(rawRefreshToken);

    this.refreshCookie.set(response, newRawRefreshToken);

    return { accessToken };
  }

  @UseGuards(EmailThrottlerGuard)
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a password reset email' })
  @ApiOkResponse({ type: MessageResponseDto, description: 'A password reset email has been sent (if applicable)' })
  @ApiErrorResponses([400, 'Invalid input'])
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<MessageResponseDto> {
    return this.passwordResetService.forgotPassword(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using the token received by email' })
  @ApiOkResponse({ type: MessageResponseDto, description: 'Password has been reset' })
  @ApiErrorResponses([400, 'Invalid, expired, or already-used token; or invalid input'])
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<MessageResponseDto> {
    return this.passwordResetService.resetPassword(dto);
  }

  @Get('me')
  @Authorize()
  @ApiOperation({ summary: 'Get the currently authenticated user' })
  @ApiOkResponse({ type: MeResponseDto })
  @ApiErrorResponses(401)
  getMe(@CurrentUser() user: JwtPayload): Promise<MeResponseDto> {
    return this.accountProfileService.getMe(user.sub, user);
  }

  @Authorize()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log out the current session (revokes its refresh token)' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiErrorResponses(401)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<MessageResponseDto> {
    const rawRefreshToken = this.refreshCookie.read(request);

    if (rawRefreshToken) {
      await this.sessionService.logout(rawRefreshToken);
    }

    this.refreshCookie.clear(response);

    return { message: 'Logged out' };
  }

  @Authorize()
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log out of all sessions (revokes every refresh token of the current user)' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiErrorResponses(401)
  async logoutAll(
    @CurrentUser() user: JwtPayload,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MessageResponseDto> {
    await this.sessionService.logoutAll(user.sub);

    this.refreshCookie.clear(response);

    return { message: 'Logged out of all devices' };
  }
}
