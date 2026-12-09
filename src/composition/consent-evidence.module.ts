import { Global, Module } from '@nestjs/common';
import { AdministrationModule } from '#src/modules/administration/administration.module.js';
import { AdministrationService } from '#src/modules/administration/services/administration.service.js';
import { ConsentEvidence } from '#src/modules/auth/services/contracts/consent-evidence.port.js';

/**
 * Composition root ghép Port `ConsentEvidence` của `auth` vào `AdministrationService` (ADR 0026). Hai module không
 * import nhau; `useFactory` có kiểu trả `ConsentEvidence` để trình biên dịch kiểm hai bên còn khớp. `@Global` để
 * `AuthModule` nhận Port mà không import `administration`.
 */
@Global()
@Module({
  imports: [AdministrationModule],
  providers: [
    {
      provide: ConsentEvidence,
      useFactory: (administration: AdministrationService): ConsentEvidence => administration,
      inject: [AdministrationService],
    },
  ],
  exports: [ConsentEvidence],
})
export class ConsentEvidenceModule {}
