import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import { AuthorizeAccountType } from '#src/security/authorization/account-type/authorize-account-type.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { ConsentService } from '#src/modules/administration/compliance/services/consent.service.js';
import { MarketingConsentResponseDto } from '#src/modules/administration/compliance/storefront/dto/marketing-consent-response.dto.js';
import { UpdateMarketingConsentDto } from '#src/modules/administration/compliance/storefront/dto/marketing-consent.dto.js';

/**
 * Lựa chọn email marketing trong cài đặt Tài khoản, chỉ Khách hàng (US-509 AC2, CMP-03). Route ở `compliance`
 * (administration.md §2.4.1, Ticket 112 Q1); mỗi lần đổi là một Bằng chứng đồng ý riêng, kênh `ACCOUNT`.
 */
@ApiTags(API_TAGS.STOREFRONT_CONSENTS.name)
@Controller('me/consents/marketing-email')
export class MeMarketingConsentController {
  constructor(private readonly consents: ConsentService) {}

  @Get()
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Read the current marketing email choice; null when the customer has never chosen' })
  @ApiOkResponse({ type: MarketingConsentResponseDto })
  @ApiErrorResponses(401, 403)
  get(@CurrentUser() user: JwtPayload): Promise<MarketingConsentResponseDto> {
    return this.consents.getMarketingChoice(user.sub);
  }

  @Patch()
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({
    summary: 'Give, change or withdraw the marketing email choice; each change stores a new consent record, the same value stores none',
  })
  @ApiOkResponse({ type: MarketingConsentResponseDto })
  @ApiErrorResponses(400, 401, 403)
  change(@CurrentUser() user: JwtPayload, @Body() dto: UpdateMarketingConsentDto): Promise<MarketingConsentResponseDto> {
    return this.consents.changeMarketingChoice(user.sub, dto.granted);
  }
}
