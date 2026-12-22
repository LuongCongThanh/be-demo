import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { DataAccessLogService } from '#src/modules/administration/compliance/services/data-access-log.service.js';
import { ListDataAccessLogsQueryDto } from '#src/modules/administration/compliance/admin/dto/data-access-log-query.dto.js';
import { PaginatedDataAccessLogsResponseDto } from '#src/modules/administration/compliance/admin/dto/data-access-log-response.dto.js';

/** Lịch sử truy cập dữ liệu cá nhân (US-1102, Ticket 116 AC05): chỉ Admin (`ADMINISTRATION_DATA_ACCESS_LOG_VIEW`, Q7). */
@ApiTags(API_TAGS.ADMIN_DATA_ACCESS_LOGS.name)
@Controller('admin/data-access-logs')
export class AdminDataAccessLogsController {
  constructor(private readonly logs: DataAccessLogService) {}

  @Get()
  @Authorize(Permission.ADMINISTRATION_DATA_ACCESS_LOG_VIEW)
  @ApiOperation({
    summary: 'List views of customer personal data newest first, filtered by viewer, action, customer, order and a createdAt window',
  })
  @ApiOkResponse({ type: PaginatedDataAccessLogsResponseDto })
  @ApiErrorResponses(400, 401, 403)
  list(
    @Query() { page, limit, staffUserId, action, subjectUserId, orderId, from, to }: ListDataAccessLogsQueryDto,
  ): Promise<PaginatedDataAccessLogsResponseDto> {
    return this.logs.list({ page, limit, staffUserId, action, subjectUserId, orderId, from, to });
  }
}
