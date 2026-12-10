import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { MyAccountService } from '#src/modules/user-profile/application/my-account.service.js';
import { MeResponseDto } from '#src/modules/user-profile/presentation/dto/me-response.dto.js';
import { UpdateMeDto } from '#src/modules/user-profile/presentation/dto/update-me.dto.js';

/** `GET`/`PATCH /me` cho mọi loại Tài khoản (user-profile.md §4.2). Đổi mật khẩu `PUT /me/password` thuộc `auth`. */
@ApiTags(API_TAGS.STOREFRONT_AUTH.name)
@Controller('me')
export class MeController {
  constructor(private readonly myAccountService: MyAccountService) {}

  @Get()
  @Authorize()
  @ApiOperation({ summary: 'Get the signed-in account; internal accounts also get their role and permissions' })
  @ApiOkResponse({ type: MeResponseDto })
  @ApiErrorResponses(401)
  getProfile(@CurrentUser() user: JwtPayload): Promise<MeResponseDto> {
    return this.myAccountService.getMe({ accountId: user.sub, accountType: user.role });
  }

  @Patch()
  @Authorize()
  @ApiOperation({ summary: 'Update the signed-in account: name for everyone; phone and languages for customers only. Email cannot be changed' })
  @ApiOkResponse({ type: MeResponseDto })
  @ApiErrorResponses([400, 'Invalid input, or a customer-only field sent by an internal account'], 401)
  updateProfile(@CurrentUser() user: JwtPayload, @Body() dto: UpdateMeDto): Promise<MeResponseDto> {
    return this.myAccountService.updateMe({ accountId: user.sub, accountType: user.role }, dto);
  }
}
