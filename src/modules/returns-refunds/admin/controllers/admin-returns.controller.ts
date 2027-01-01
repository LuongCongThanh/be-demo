import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { CurrentUser } from '#src/security/authentication/current-user.decorator.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import type { JwtPayload } from '#src/security/contracts/jwt-payload.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { DecideReturnDto, UpdateReturnNotesDto, UpdateReturnReasonDto } from '#src/modules/returns-refunds/admin/dto/return-request.dto.js';
import { ReturnDto } from '#src/modules/returns-refunds/admin/dto/return-response.dto.js';
import { toReturnDto } from '#src/modules/returns-refunds/admin/mappers/return-response.mapper.js';
import { ReturnDecisionService } from '#src/modules/returns-refunds/services/return-decision.service.js';
import { ReturnRequestsService } from '#src/modules/returns-refunds/services/return-requests.service.js';

const NOT_FOUND: [404, string] = [404, 'Return not found'];

/** Vòng đời một Đổi trả: ghi nhận → nhận hàng → Chấp nhận hoặc Từ chối (business/05 §4.4). */
@ApiTags(API_TAGS.ADMIN_RETURNS.name)
@Authorize(Permission.OPERATIONS_RETURN_MANAGE)
@Controller('admin/returns')
export class AdminReturnsController {
  constructor(
    private readonly returns: ReturnRequestsService,
    private readonly decisions: ReturnDecisionService,
  ) {}

  @Patch(':id/reason')
  @ApiOperation({ summary: 'Correct the reason of a return before it is decided; the old and new values are audited' })
  @ApiOkResponse({ type: ReturnDto })
  @ApiErrorResponses(400, 401, 403, NOT_FOUND, [
    409,
    'Return is already decided (code invalid_transition), or it has an item sold at more than 50% off and the reason would become CHANGED_MIND (code return_reason_not_allowed)',
  ])
  async changeReason(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { reason }: UpdateReturnReasonDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnDto> {
    return toReturnDto(await this.returns.changeReason(id, reason, user.sub));
  }

  @Post(':id/receive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm that the returned goods reached the warehouse; stock does not change until the return is decided' })
  @ApiOkResponse({ type: ReturnDto })
  @ApiErrorResponses(400, 401, 403, NOT_FOUND, [409, 'Return is not in RECORDED (code invalid_transition)'])
  async receive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload): Promise<ReturnDto> {
    return toReturnDto(await this.returns.receive(id, user.sub));
  }

  @Post(':id/decide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Accept or reject a received return line by line: restocks the chosen quantity and requests the refund of what the buyer paid',
  })
  @ApiOkResponse({ type: ReturnDto })
  @ApiErrorResponses([400, 'Invalid input, not exactly one decision per item, or more accepted than returned'], 401, 403, NOT_FOUND, [
    409,
    'Return is not in RECEIVED (code invalid_transition), or the refund would exceed the amount received (code refund_exceeds_received)',
  ])
  async decide(@Param('id', ParseUUIDPipe) id: string, @Body() { items }: DecideReturnDto, @CurrentUser() user: JwtPayload): Promise<ReturnDto> {
    const decisions = items.map(({ returnItemId, quantityAccepted, restock }) => ({ returnItemId, quantityAccepted, restock }));
    await this.decisions.decide(id, decisions, user.sub);
    return toReturnDto(await this.returns.get(id));
  }

  @Patch(':id/notes')
  @ApiOperation({ summary: 'Set the notes of a return, such as goods sent back to the buyer or a shipping fee repaid outside the system' })
  @ApiOkResponse({ type: ReturnDto })
  @ApiErrorResponses(400, 401, 403, NOT_FOUND)
  async updateNotes(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { notes }: UpdateReturnNotesDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnDto> {
    return toReturnDto(await this.returns.updateNotes(id, notes, user.sub));
  }
}
