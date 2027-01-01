import { Injectable } from '@nestjs/common';
import { OrderSnapshotRepository } from '#src/modules/checkout/services/contracts/order-snapshot.repository.js';
import type { OrderSnapshot } from '#src/modules/checkout/models/order-snapshot.model.js';

/**
 * Class công khai duy nhất của `checkout`: chỉ đọc đơn cho module khác. Ghép vào Port `OrderDirectory` của
 * `returns-refunds` tại `src/composition/order-directory.module.ts`.
 */
@Injectable()
export class CheckoutService {
  constructor(private readonly orders: OrderSnapshotRepository) {}

  /** Khoá đơn tới hết giao dịch của caller rồi đọc; `null` khi không có. */
  lockOrder(orderId: string): Promise<OrderSnapshot | null> {
    return this.orders.lock(orderId);
  }

  findOrder(orderId: string): Promise<OrderSnapshot | null> {
    return this.orders.find(orderId);
  }

  orderNumbersOf(orderIds: string[]): Promise<Map<string, string>> {
    return this.orders.orderNumbersOf(orderIds);
  }
}
