import { Injectable } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { OrderNumberGenerator } from '#src/modules/checkout/services/contracts/order-number.port.js';
import { newOrderNumber } from '#src/modules/checkout/models/checkout-input.js';

/** `FS<YYMM>-` + 6 ký tự CSPRNG (BR-ORD-03, 04-data-flows §7); tháng lấy từ `Clock`. */
@Injectable()
export class RandomOrderNumberGenerator extends OrderNumberGenerator {
  constructor(private readonly clock: Clock) {
    super();
  }

  next(): string {
    return newOrderNumber(this.clock.now());
  }
}
