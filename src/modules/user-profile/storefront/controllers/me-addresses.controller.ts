import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { AuthorizeAccountType } from '#src/security/authorization/account-type/authorize-account-type.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { CustomerProfileService } from '#src/modules/user-profile/services/customer-profile.service.js';
import { CustomerAddressDto } from '#src/modules/user-profile/storefront/dto/customer-address.dto.js';
import { CustomerAddressResponseDto } from '#src/modules/user-profile/storefront/dto/customer-address-response.dto.js';
import { toCustomerAddressResponse } from '#src/modules/user-profile/storefront/mappers/customer-address-response.mapper.js';

const INVALID_ADDRESS: [400, string] = [
  400,
  'Invalid input; code `invalid_province` or `invalid_ward` when the delivery codes are not in GET /provinces',
];

/**
 * Sổ địa chỉ giao hàng, chỉ `CUSTOMER` (user-profile.md §4.3). `operationId` giữ tên từ khi route còn chung
 * controller với `/me`: client sinh từ OpenAPI không phải đổi tên hàm.
 */
@ApiTags(API_TAGS.STOREFRONT_AUTH.name)
@Controller('me/addresses')
export class MeAddressesController {
  constructor(private readonly customerProfileService: CustomerProfileService) {}

  @Get()
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ operationId: 'MeController_listAddresses_v1', summary: 'List customer delivery addresses' })
  @ApiOkResponse({ type: [CustomerAddressResponseDto] })
  async listAddresses(@CurrentUser() user: JwtPayload): Promise<CustomerAddressResponseDto[]> {
    const addresses = await this.customerProfileService.listAddresses(user.sub);
    return addresses.map(toCustomerAddressResponse);
  }

  @Post()
  @AuthorizeAccountType('CUSTOMER')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ operationId: 'MeController_createAddress_v1', summary: 'Create a customer delivery address' })
  @ApiCreatedResponse({ type: CustomerAddressResponseDto })
  @ApiErrorResponses(INVALID_ADDRESS, 401, 403)
  async createAddress(@CurrentUser() user: JwtPayload, @Body() dto: CustomerAddressDto): Promise<CustomerAddressResponseDto> {
    const address = await this.customerProfileService.createAddress(user.sub, dto);
    return toCustomerAddressResponse(address);
  }

  @Patch(':addressId')
  @AuthorizeAccountType('CUSTOMER')
  @ApiOperation({ operationId: 'MeController_updateAddress_v1', summary: 'Update a customer delivery address' })
  @ApiOkResponse({ type: CustomerAddressResponseDto })
  @ApiErrorResponses(INVALID_ADDRESS, 401, 403, [404, 'Address not found'])
  async updateAddress(
    @CurrentUser() user: JwtPayload,
    @Param('addressId', ParseUUIDPipe) addressId: string,
    @Body() dto: CustomerAddressDto,
  ): Promise<CustomerAddressResponseDto> {
    const address = await this.customerProfileService.updateAddress(user.sub, addressId, dto);
    return toCustomerAddressResponse(address);
  }

  @Delete(':addressId')
  @AuthorizeAccountType('CUSTOMER')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'MeController_deleteAddress_v1', summary: 'Delete a customer delivery address' })
  @ApiNoContentResponse()
  @ApiErrorResponses(400, 401, 403, [404, 'Address not found'])
  async deleteAddress(@CurrentUser() user: JwtPayload, @Param('addressId', ParseUUIDPipe) addressId: string): Promise<void> {
    await this.customerProfileService.deleteAddress(user.sub, addressId);
  }
}
