import { Module } from '@nestjs/common';
import { AdministrationService } from '#src/modules/administration/services/administration.service.js';
import { PrismaConsentRepository } from '#src/modules/administration/compliance/data/prisma-consent.repository.js';
import { ConsentRepository } from '#src/modules/administration/compliance/services/contracts/consent.repository.js';
import { ConsentService } from '#src/modules/administration/compliance/services/consent.service.js';

/**
 * Quản trị: hiện chỉ có phần Bằng chứng đồng ý của `compliance` (Ticket 103). `settings/`, `reporting/`, phần còn
 * lại của `compliance/` thêm ở các Ticket sau. `AdministrationService` là provider duy nhất export cho nơi khác.
 */
@Module({
  providers: [AdministrationService, ConsentService, PrismaConsentRepository, { provide: ConsentRepository, useExisting: PrismaConsentRepository }],
  exports: [AdministrationService],
})
export class AdministrationModule {}
