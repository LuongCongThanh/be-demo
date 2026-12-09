import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiAcceptedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { EmailThrottlerGuard } from '#src/modules/auth/api/guards/email-throttler.guard.js';
import { ResendActivationDto } from '#src/modules/auth/api/dto/resend-activation.dto.js';
import { LoginDto } from '#src/modules/auth/api/dto/login.dto.js';
import { LoginResponseDto } from '#src/modules/auth/api/dto/login-response.dto.js';
import { RefreshResponseDto } from '#src/modules/auth/api/dto/refresh-response.dto.js';
import { MeResponseDto } from '#src/modules/auth/api/dto/auth-user-response.dto.js';
import { MessageResponseDto } from '#src/modules/auth/api/dto/message-response.dto.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { RegistrationService } from '#src/modules/auth/services/signup/registration.service.js';
import { GoogleLoginService } from '#src/modules/auth/services/login/google-login.service.js';
import { RefreshTokenCookie } from '#src/modules/auth/api/controllers/refresh-token-cookie.util.js';
import { SessionService } from '#src/modules/auth/services/login/session.service.js';
import { CurrentAccountService } from '#src/modules/auth/services/login/current-account.service.js';
import { RegisterDto } from '#src/modules/auth/api/dto/register.dto.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { GoogleLoginDto } from '#src/modules/auth/api/dto/google-login.dto.js';
import { ApiRequiredClientSurface, RequiredClientSurface } from '#src/modules/auth/api/controllers/client-surface.decorator.js';
import type { ClientSurface } from '#src/modules/auth/models/client-surface.js';

// Mức throttle mặc định (20 request/phút) cho các route không cần siết chặt
// hơn mức global — dùng chung để đổi 1 chỗ thay vì lặp lại object này ở từng
// `@Throttle()` (register, refresh).
const DEFAULT_THROTTLE = { default: { limit: 20, ttl: 60_000 } };

@ApiTags(API_TAGS.STOREFRONT_AUTH.name)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registrationService: RegistrationService,
    private readonly sessionService: SessionService,
    private readonly googleLoginService: GoogleLoginService,
    private readonly currentAccountService: CurrentAccountService,
    private readonly refreshCookie: RefreshTokenCookie,
  ) {}

  // Theo IP (mức mặc định) và theo email (EmailThrottlerGuard): mỗi request hợp lệ gửi một thư tới email đó.
  @Throttle(DEFAULT_THROTTLE)
  @UseGuards(EmailThrottlerGuard)
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Register a Customer: creates a pending account and emails an activation link (same response for every valid email)' })
  @ApiAcceptedResponse({ type: MessageResponseDto, description: 'Check your email to activate your account' })
  @ApiErrorResponses([400, 'Invalid input; `code: consent_required` when consent is not given or policyVersion is not the accepted version'])
  async register(@Body() dto: RegisterDto): Promise<MessageResponseDto> {
    return this.registrationService.register(dto);
  }

  @UseGuards(EmailThrottlerGuard)
  @Post('resend-activation')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Email a new activation link to a Customer awaiting activation (same response for every email)' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiErrorResponses([400, 'Invalid input'])
  async resendActivation(@Body() dto: ResendActivationDto): Promise<MessageResponseDto> {
    return this.registrationService.resendActivation(dto.email);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and receive an access token (refresh token is set as an HttpOnly cookie)' })
  @ApiRequiredClientSurface()
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses(
    [400, 'Invalid input, or X-Client-Surface header missing or unknown'],
    [401, 'Invalid credentials, account not active, account type not accepted on this surface, or email not verified'],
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
  @ApiOperation({
    summary: 'Sign in, create or activate a Customer using a Google ID token; asks for missing data-processing consent with consent_required',
  })
  @ApiRequiredClientSurface()
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiErrorResponses(
    [
      400,
      'Invalid input, X-Client-Surface header missing or unknown, or `code: consent_required` (new or awaiting-activation account without valid consent)',
    ],
    [401, 'Invalid or unverified Google credentials, account not allowed, or the backoffice surface (no Google sign-in there)'],
  )
  async googleLogin(
    @Body() dto: GoogleLoginDto,
    @RequiredClientSurface() surface: ClientSurface,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponseDto> {
    const { accessToken, rawRefreshToken, user } = await this.googleLoginService.googleLogin(dto, surface);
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
