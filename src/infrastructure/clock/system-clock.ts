import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';

/** Adapter production: giờ hệ thống. */
@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
