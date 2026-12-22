import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuditModule } from '#src/infrastructure/audit/audit.module.js';
import { AdministrationService } from '#src/modules/administration/services/administration.service.js';
import { AdminAuditLogsController } from '#src/modules/administration/audit/admin/controllers/admin-audit-logs.controller.js';
import { PrismaAuditLogRepository } from '#src/modules/administration/audit/data/prisma-audit-log.repository.js';
import { AuditLogRepository } from '#src/modules/administration/audit/services/contracts/audit-log.repository.js';
import { AuditService } from '#src/modules/administration/audit/services/audit.service.js';
import { PrismaConsentRepository } from '#src/modules/administration/compliance/data/prisma-consent.repository.js';
import { ConsentRepository } from '#src/modules/administration/compliance/services/contracts/consent.repository.js';
import { ConsentService } from '#src/modules/administration/compliance/services/consent.service.js';
import { MeMarketingConsentController } from '#src/modules/administration/compliance/storefront/controllers/me-marketing-consent.controller.js';
import { AdminDataAccessLogsController } from '#src/modules/administration/compliance/admin/controllers/admin-data-access-logs.controller.js';
import { PrismaDataAccessLogRepository } from '#src/modules/administration/compliance/data/prisma-data-access-log.repository.js';
import { DataAccessLogRepository } from '#src/modules/administration/compliance/services/contracts/data-access-log.repository.js';
import { DataAccessLogService } from '#src/modules/administration/compliance/services/data-access-log.service.js';
import { AdminSettingsController } from '#src/modules/administration/settings/admin/controllers/admin-settings.controller.js';
import { PrismaSettingsRepository } from '#src/modules/administration/settings/data/prisma-settings.repository.js';
import { SettingsRepository } from '#src/modules/administration/settings/services/contracts/settings.repository.js';
import { SettingsService } from '#src/modules/administration/settings/services/settings.service.js';

/**
 * Quản trị: Bằng chứng đồng ý, lựa chọn email marketing của Khách hàng (`/me/consents`, Ticket 112) và đọc lịch sử truy cập
 * dữ liệu cá nhân của `compliance` (Ticket 103, 116), Cấu hình vận hành (`settings`) và đọc audit log back-office
 * (`audit`, Ticket 89). `reporting/` và phần còn lại của `compliance/` thêm ở các Ticket sau. `AdministrationService` là
 * provider duy nhất export cho nơi khác.
 */
@Module({
  // PassportModule cấp AuthModuleOptions cho JwtAuthGuard (@Authorize); strategy 'jwt' do AuthModule đăng ký.
  imports: [PassportModule.register({}), AuditModule],
  controllers: [AdminSettingsController, AdminAuditLogsController, AdminDataAccessLogsController, MeMarketingConsentController],
  providers: [
    AdministrationService,
    ConsentService,
    PrismaConsentRepository,
    { provide: ConsentRepository, useExisting: PrismaConsentRepository },
    DataAccessLogService,
    PrismaDataAccessLogRepository,
    { provide: DataAccessLogRepository, useExisting: PrismaDataAccessLogRepository },
    SettingsService,
    PrismaSettingsRepository,
    { provide: SettingsRepository, useExisting: PrismaSettingsRepository },
    AuditService,
    PrismaAuditLogRepository,
    { provide: AuditLogRepository, useExisting: PrismaAuditLogRepository },
  ],
  exports: [AdministrationService],
})
export class AdministrationModule {}
