import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { EmailThrottlerGuard } from '#src/modules/auth/api/guards/email-throttler.guard.js';
import { ResendVerificationDto } from '#src/modules/auth/api/dto/resend-verification.dto.js';
import { VerifyEmailDto } from '#src/modules/auth/api/dto/verify-email.dto.js';
import { LoginDto } from '#src/modules/auth/api/dto/login.dto.js';
import { LoginResponseDto } from '#src/modules/auth/api/dto/login-response.dto.js';
import { RefreshResponseDto } from '#src/modules/auth/api/dto/refresh-response.dto.js';
import { MeResponseDto } from '#src/modules/auth/api/dto/auth-user-response.dto.js';
import { MessageResponseDto } from '#src/modules/auth/api/dto/message-response.dto.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { RegistrationService } from '#src/modules/auth/services/signup/registration.service.js';
import { EmailVerificationService } from '#src/modules/auth/services/signup/email-verification.service.js';
import { GoogleLoginService } from '#src/modules/auth/services/login/google-login.service.js';
import { RefreshTokenCookie } from '#src/modules/auth/api/controllers/refresh-token-cookie.util.js';
import { SessionService } from '#src/modules/auth/services/login/session.service.js';
import { CurrentAccountService } from '#src/modules/auth/services/login/current-account.service.js';
import { RegisterDto } from '#src/modules/auth/api/dto/register.dto.js';
import { RegisterResponseDto } from '#src/modules/auth/api/dto/register-response.dto.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { GoogleLoginDto } from '#src/modules/auth/api/dto/google-login.dto.js';
import { ApiRequiredClientSurface, RequiredClientSurface } from '#src/modules/auth/api/controllers/client-surface.decorator.js';
import type { ClientSurface } from '#src/modules/auth/models/client-surface.js';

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
    private readonly currentAccountService: CurrentAccountService,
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
  @ApiErrorResponses([404, 'Invalid email or code'], [400, 'Invalid input, code already used or expired, or too many attempts'])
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
  @ApiRequiredClientSurface()
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses(
    [400, 'Invalid input, or X-Client-Surface header missing or unknown'],
    [401, 'Invalid credentials, account type not accepted on this surface, or email not verified'],
  )
  async login(
    @Body() dto: LoginDto,
    @RequiredClientSurface() surface: ClientSurface,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponseDto> {
    const { accessToken, rawRefreshToken, user } = await this.sessionService.login(dto, surface);

    this.refreshCookie.set(response, rawRefreshToken);

    return { accessToken, user };
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in or create a Customer using a Google ID token' })
  @ApiRequiredClientSurface()
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses(
    [400, 'Invalid input, or X-Client-Surface header missing or unknown'],
    [401, 'Invalid or unverified Google credentials, or the backoffice surface (no Google sign-in there)'],
  )
  async googleLogin(
    @Body() dto: GoogleLoginDto,
    @RequiredClientSurface() surface: ClientSurface,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponseDto> {
    const { accessToken, rawRefreshToken, user } = await this.googleLoginService.googleLogin(dto.idToken, surface);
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

  @Get('me')
  @Authorize()
  @ApiOperation({ summary: 'Get the currently authenticated user' })
  @ApiOkResponse({ type: MeResponseDto })
  @ApiErrorResponses(401)
  getMe(@CurrentUser() user: JwtPayload): Promise<MeResponseDto> {
    return this.currentAccountService.getMe(user.sub);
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
  async logoutAll(@CurrentUser() user: JwtPayload, @Res({ passthrough: true }) response: Response): Promise<MessageResponseDto> {
    await this.sessionService.logoutAll(user.sub);

    this.refreshCookie.clear(response);

    return { message: 'Logged out of all devices' };
  }
}
