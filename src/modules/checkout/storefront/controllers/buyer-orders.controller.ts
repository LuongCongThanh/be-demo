import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { BuyerOrdersService } from '#src/modules/checkout/services/buyer-orders.service.js';
import {
  BuyerOrderDetailDto,
  ListBuyerOrdersQueryDto,
  PaginatedBuyerOrdersResponseDto,
} from '#src/modules/checkout/storefront/dto/buyer-order.dto.js';
import { toBuyerOrderDetail, toBuyerOrderPage } from '#src/modules/checkout/storefront/mappers/buyer-order-response.mapper.js';
import { AuthorizeAccountType } from '#src/security/authorization/account-type/authorize-account-type.decorator.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';

const ORDER_CODE_PARAM = { name: 'code', description: 'Order number (BR-ORD-03)', example: 'FS2612-7K3QZD' };

/** Khách hàng xem và huỷ đơn của chính mình (US-402, US-403). Đơn không thuộc người gọi trả 404 như đơn không có. */
@ApiTags(API_TAGS.STOREFRONT_ORDERS.name)
@Controller()
@AuthorizeAccountType('CUSTOMER')
export class BuyerOrdersController {
  constructor(private readonly orders: BuyerOrdersService) {}

  @Get('me/orders')
  @ApiOperation({ summary: "List the signed-in customer's orders, newest first, optionally filtered by status" })
  @ApiOkResponse({ type: PaginatedBuyerOrdersResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async list(@Query() query: ListBuyerOrdersQueryDto, @CurrentUser() user: JwtPayload): Promise<PaginatedBuyerOrdersResponseDto> {
    return toBuyerOrderPage(await this.orders.list(user.sub, { page: query.page, limit: query.limit, status: query.status }));
  }

  @Get('orders/:code')
  @ApiOperation({ summary: "Get one of the signed-in customer's orders with its lines as placed" })
  @ApiParam(ORDER_CODE_PARAM)
  @ApiOkResponse({ type: BuyerOrderDetailDto })
  @ApiErrorResponses(401, 403, [404, 'Order not found'])
  async get(@Param('code') code: string, @CurrentUser() user: JwtPayload): Promise<BuyerOrderDetailDto> {
    return toBuyerOrderDetail(await this.orders.get(user.sub, code));
  }

  @Post('orders/:code/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Cancel one of the signed-in customer's COD orders before packing; returns stock and the voucher use once",
  })
  @ApiParam(ORDER_CODE_PARAM)
  @ApiOkResponse({ type: BuyerOrderDetailDto })
  @ApiErrorResponses(401, 403, [404, 'Order not found'], [409, 'Order cannot be cancelled in its status (code invalid_transition)'])
  async cancel(@Param('code') code: string, @CurrentUser() user: JwtPayload): Promise<BuyerOrderDetailDto> {
    return toBuyerOrderDetail(await this.orders.cancel(user.sub, code));
  }
}
