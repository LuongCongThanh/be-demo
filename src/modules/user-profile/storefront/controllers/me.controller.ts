import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthorizeAccountType } from '#src/security/authorization/account-type/authorize-account-type.decorator.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { CustomerProfileService } from '#src/modules/user-profile/application/customer-profile.service.js';
import { CustomerProfileResponseDto } from '#src/modules/user-profile/storefront/dto/customer-profile-response.dto.js';
import { UpdateCustomerProfileDto } from '#src/modules/user-profile/storefront/dto/update-customer-profile.dto.js';
import { CustomerAddressDto } from '#src/modules/user-profile/storefront/dto/customer-address.dto.js';
import { CustomerAddressResponseDto } from '#src/modules/user-profile/storefront/dto/customer-address-response.dto.js';
import { toCustomerAddressResponse } from '#src/modules/user-profile/storefront/mappers/customer-address-response.mapper.js';

/**
 * Hồ sơ Khách hàng (user-profile.md, US-505) — route mua hàng đầu tiên, chỉ
 * `CUSTOMER`. Khác `GET /auth/me` (mọi vai trò, phục vụ khôi phục phiên).
 */
@ApiTags(API_TAGS.STOREFRONT_AUTH.name)
@Controller('me')
export class MeController {
  constructor(private readonly customerProfileService: CustomerProfileService) {}

  @Get()
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Get the signed-in customer profile (CUSTOMER only)' })
  @ApiOkResponse({ type: CustomerProfileResponseDto })
  @ApiErrorResponses(401, 403)
  getProfile(@CurrentUser() user: JwtPayload): Promise<CustomerProfileResponseDto> {
    return this.customerProfileService.getCustomerProfile(user.sub);
  }

  @Patch()
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Update the signed-in customer profile' })
  @ApiOkResponse({ type: CustomerProfileResponseDto })
  async updateProfile(@CurrentUser() user: JwtPayload, @Body() dto: UpdateCustomerProfileDto): Promise<CustomerProfileResponseDto> {
    return this.customerProfileService.updateCustomerProfile(user.sub, dto);
  }

  @Get('addresses')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'List customer delivery addresses' })
  @ApiOkResponse({ type: [CustomerAddressResponseDto] })
  async listAddresses(@CurrentUser() user: JwtPayload): Promise<CustomerAddressResponseDto[]> {
    const addresses = await this.customerProfileService.listAddresses(user.sub);
    return addresses.map(toCustomerAddressResponse);
  }

  @Post('addresses')
  @AuthorizeAccountType('CUSTOMER')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a customer delivery address' })
  @ApiCreatedResponse({ type: CustomerAddressResponseDto })
  async createAddress(@CurrentUser() user: JwtPayload, @Body() dto: CustomerAddressDto): Promise<CustomerAddressResponseDto> {
    const address = await this.customerProfileService.createAddress(user.sub, dto);
    return toCustomerAddressResponse(address);
  }

  @Patch('addresses/:addressId')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ summary: 'Update a customer delivery address' })
  @ApiOkResponse({ type: CustomerAddressResponseDto })
  async updateAddress(
    @CurrentUser() user: JwtPayload,
    @Param('addressId') addressId: string,
    @Body() dto: CustomerAddressDto,
  ): Promise<CustomerAddressResponseDto> {
    const address = await this.customerProfileService.updateAddress(user.sub, addressId, dto);
    return toCustomerAddressResponse(address);
  }

  @Delete('addresses/:addressId')
  @AuthorizeAccountType('CUSTOMER')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a customer delivery address' })
  @ApiNoContentResponse()
  async deleteAddress(@CurrentUser() user: JwtPayload, @Param('addressId') addressId: string): Promise<void> {
    await this.customerProfileService.deleteAddress(user.sub, addressId);
  }
}
