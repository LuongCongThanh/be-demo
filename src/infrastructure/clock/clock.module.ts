import { Global, Module } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { SystemClock } from '#src/infrastructure/clock/system-clock.js';

@Global()
@Module({
  providers: [SystemClock, { provide: Clock, useExisting: SystemClock }],
  exports: [Clock],
})
export class ClockModule {}
