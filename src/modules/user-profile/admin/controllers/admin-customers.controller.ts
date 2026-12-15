import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { CustomerAccountService } from '#src/modules/user-profile/services/customer-account.service.js';
import { toCustomerDetailResponse, toPaginatedCustomerResponse } from '#src/modules/user-profile/admin/mappers/customer-response.mapper.js';
import { ListCustomersQueryDto } from '#src/modules/user-profile/admin/dto/list-customers-query.dto.js';
import { PaginatedCustomerResponseDto } from '#src/modules/user-profile/admin/dto/paginated-customer-response.dto.js';
import { DisableCustomerDto } from '#src/modules/user-profile/admin/dto/disable-customer.dto.js';
import { CustomerDetailResponseDto } from '#src/modules/user-profile/admin/dto/customer-detail-response.dto.js';

@ApiTags(API_TAGS.ADMIN_CUSTOMERS.name)
@Authorize(Permission.ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW)
@Controller('admin/customers')
export class AdminCustomersController {
  constructor(private readonly customers: CustomerAccountService) {}

  @Get()
  @ApiOperation({
    summary:
      'List customer accounts, newest first; q matches a phone number (digits only) or an email (case-insensitive), status filters (requires ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW)',
  })
  @ApiOkResponse({ type: PaginatedCustomerResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async findAll(@Query() { page, limit, q, status }: ListCustomersQueryDto, @CurrentUser() user: JwtPayload) {
    return toPaginatedCustomerResponse(await this.customers.findAllCustomers({ q, status }, page, limit, user.sub));
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Get one customer account with its sign-in methods and latest disablement; no orders or addresses (requires ADMINISTRATION_CUSTOMER_ACCOUNT_VIEW)',
  })
  @ApiOkResponse({ type: CustomerDetailResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Customer not found'])
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return toCustomerDetailResponse(await this.customers.findOneCustomer(id, user.sub));
  }

  @Post(':id/disable')
  @Authorize(Permission.ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE)
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Disable a PENDING or ACTIVE customer account with a required reason: sessions end at once and no email is sent (requires ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE)',
  })
  @ApiOkResponse({ type: CustomerDetailResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Customer not found'], [409, 'Customer account is already disabled'])
  async disable(@Param('id', ParseUUIDPipe) id: string, @Body() { reason }: DisableCustomerDto, @CurrentUser() user: JwtPayload) {
    return toCustomerDetailResponse(await this.customers.disableCustomer(id, reason, user.sub));
  }

  @Post(':id/enable')
  @Authorize(Permission.ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE)
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Enable a DISABLED customer account: ACTIVE when it has a password or a linked Google account, otherwise PENDING (requires ADMINISTRATION_CUSTOMER_ACCOUNT_MANAGE)',
  })
  @ApiOkResponse({ type: CustomerDetailResponseDto })
  @ApiErrorResponses(400, 401, 403, [404, 'Customer not found'], [409, 'Customer account is not disabled'])
  async enable(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return toCustomerDetailResponse(await this.customers.enableCustomer(id, user.sub));
  }
}
