import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { CreateReturnDto } from '#src/modules/returns-refunds/admin/dto/return-request.dto.js';
import { ReturnDto } from '#src/modules/returns-refunds/admin/dto/return-response.dto.js';
import { toReturnDto } from '#src/modules/returns-refunds/admin/mappers/return-response.mapper.js';
import { ReturnRequestsService } from '#src/modules/returns-refunds/services/return-requests.service.js';

/** Đổi trả của một đơn (US-606). Chỉ Quản lý shop và Admin ghi nhận; Người mua không có API tạo yêu cầu (BR-RET-04). */
@ApiTags(API_TAGS.ADMIN_RETURNS.name)
@Controller('admin/orders/:id/returns')
export class AdminOrderReturnsController {
  constructor(private readonly returns: ReturnRequestsService) {}

  @Get()
  @Authorize(Permission.OPERATIONS_RETURN_VIEW)
  @ApiOperation({ summary: 'List the returns of an order, newest first, with their lines and refund' })
  @ApiOkResponse({ type: [ReturnDto] })
  @ApiErrorResponses(400, 401, 403, [404, 'Order not found'])
  async list(@Param('id', ParseUUIDPipe) orderId: string): Promise<ReturnDto[]> {
    return (await this.returns.listOfOrder(orderId)).map(toReturnDto);
  }

  @Post()
  @Authorize(Permission.OPERATIONS_RETURN_MANAGE)
  @ApiOperation({
    summary: 'Record a return of a delivered order within 7 x 24 hours of delivery; the request time is set by the server',
  })
  @ApiCreatedResponse({ type: ReturnDto })
  @ApiErrorResponses(
    [400, 'Invalid input, or an item that is not part of the order'],
    401,
    403,
    [404, 'Order not found'],
    [
      409,
      'Order is not delivered or the 7 days are over (code return_not_allowed), not enough left to return (code return_quantity_exceeded), or an item sold at more than 50% off with reason CHANGED_MIND (code return_reason_not_allowed)',
    ],
  )
  async create(
    @Param('id', ParseUUIDPipe) orderId: string,
    @Body() { reason, channel, items }: CreateReturnDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnDto> {
    const lines = items.map(({ orderItemId, quantity }) => ({ orderItemId, quantity }));
    return toReturnDto(await this.returns.record(orderId, { reason, channel, items: lines }, user.sub));
  }
}
