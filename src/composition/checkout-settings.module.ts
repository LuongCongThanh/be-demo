import { Global, Module } from '@nestjs/common';
import { AdministrationModule } from '#src/modules/administration/administration.module.js';
import { AdministrationService } from '#src/modules/administration/services/administration.service.js';
import { CheckoutSettings } from '#src/modules/checkout/services/contracts/checkout-settings.port.js';

/**
 * Composition root ghép Port `CheckoutSettings` của `checkout` vào `AdministrationService` (ADR 0036, theo mẫu ADR 0026).
 * Hai module không import nhau; `useFactory` có kiểu trả `CheckoutSettings` để trình biên dịch kiểm hai bên còn khớp.
 * `@Global` để `CheckoutModule` nhận Port mà không import `administration`.
 */
@Global()
@Module({
  imports: [AdministrationModule],
  providers: [
    {
      provide: CheckoutSettings,
      useFactory: (administration: AdministrationService): CheckoutSettings => administration,
      inject: [AdministrationService],
    },
  ],
  exports: [CheckoutSettings],
})
export class CheckoutSettingsModule {}
