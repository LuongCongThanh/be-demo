import { Injectable } from '@nestjs/common';
import { OrderNumberGenerator } from '#src/modules/checkout/services/contracts/order-number.port.js';
import { newOrderNumber } from '#src/modules/checkout/models/checkout-input.js';

/** `FS<YYMM>-` + 6 ký tự CSPRNG (BR-ORD-03, 04-data-flows §7). */
@Injectable()
export class RandomOrderNumberGenerator extends OrderNumberGenerator {
  next(): string {
    return newOrderNumber();
  }
}
