import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { ListRefundsQueryDto, PaginatedRefundsResponseDto, RecordRefundDto, RefundDto } from '#src/modules/returns-refunds/admin/dto/refund.dto.js';
import { toRefundDto } from '#src/modules/returns-refunds/admin/mappers/refund-response.mapper.js';
import { RefundsService } from '#src/modules/returns-refunds/services/refunds.service.js';

/** Hoàn tiền thủ công (US-605, US-608): danh sách chờ xử lý và ghi nhận đã hoàn. */
@ApiTags(API_TAGS.ADMIN_REFUNDS.name)
@Controller('admin/refunds')
export class AdminRefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @Get()
  @Authorize(Permission.OPERATIONS_REFUND_VIEW)
  @ApiOperation({ summary: 'List refunds newest first, filtered by status and reason, with the gateway payment to refund' })
  @ApiOkResponse({ type: PaginatedRefundsResponseDto })
  @ApiErrorResponses(400, 401, 403)
  async list(@Query() { page, limit, status, reason }: ListRefundsQueryDto): Promise<PaginatedRefundsResponseDto> {
    const { data, meta } = await this.refunds.list({ page, limit, status, reason });
    return { data: data.map(toRefundDto), meta };
  }

  @Post(':id/record')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.OPERATIONS_REFUND_MANAGE)
  @ApiOperation({
    summary: 'Record a refund made by hand: gatewayRefundRef for an online payment, bankTransferRef and the last 4 account digits for a COD order',
  })
  @ApiOkResponse({ type: RefundDto })
  @ApiErrorResponses(
    [400, 'Invalid input, references that do not fit the payment method, or a date in the future'],
    401,
    403,
    [404, 'Refund not found'],
    [409, 'Refund is already recorded (code refund_already_recorded)'],
  )
  async record(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { gatewayRefundRef, bankTransferRef, receivingAccountLast4, refundedAt }: RecordRefundDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<RefundDto> {
    return toRefundDto(await this.refunds.record(id, { gatewayRefundRef, bankTransferRef, receivingAccountLast4, refundedAt }, user.sub));
  }
}
