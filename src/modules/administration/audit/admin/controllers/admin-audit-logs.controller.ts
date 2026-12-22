import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '#src/common/swagger/api-error-responses.decorator.js';
import { API_TAGS } from '#src/common/swagger/api-tags.js';
import { Authorize } from '#src/security/authorization/permissions/authorize.decorator.js';
import { Permission } from '#src/security/contracts/permission.enum.js';
import { AuditService } from '#src/modules/administration/audit/services/audit.service.js';
import { ListAuditLogsQueryDto } from '#src/modules/administration/audit/admin/dto/audit-log-query.dto.js';
import { PaginatedAuditLogsResponseDto } from '#src/modules/administration/audit/admin/dto/audit-log-response.dto.js';

/** Audit log back-office (Ticket 89 AC10): chỉ Admin (`ADMINISTRATION_AUDIT_LOG_VIEW`, Q2); đọc không ghi audit. */
@ApiTags(API_TAGS.ADMIN_AUDIT_LOGS.name)
@Controller('admin/audit-logs')
export class AdminAuditLogsController {
  constructor(private readonly audits: AuditService) {}

  @Get()
  @Authorize(Permission.ADMINISTRATION_AUDIT_LOG_VIEW)
  @ApiOperation({ summary: 'List back-office writes newest first, filtered by actor, entity type and id, and a createdAt window' })
  @ApiOkResponse({ type: PaginatedAuditLogsResponseDto })
  @ApiErrorResponses(400, 401, 403)
  list(@Query() { page, limit, actorUserId, entityType, entityId, from, to }: ListAuditLogsQueryDto): Promise<PaginatedAuditLogsResponseDto> {
    return this.audits.list({ page, limit, actorUserId, entityType, entityId, from, to });
  }
}
