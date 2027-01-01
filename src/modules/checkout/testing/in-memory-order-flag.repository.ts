import type { FlagResolution, NewOrderFlag, OrderFlagState, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';

/** Fake của `OrderFlagRepository`. Cờ thứ n có id `flag-n`; `resolutions` giữ người và lúc gỡ theo id. */
export class InMemoryOrderFlagRepository extends OrderFlagRepository {
  flags: NewOrderFlag[] = [];
  readonly resolutions = new Map<string, FlagResolution>();

  async add(flag: NewOrderFlag): Promise<void> {
    this.flags.push(flag);
  }

  async hasOpen(orderId: string, type: OrderFlagType): Promise<boolean> {
    return this.openIds(orderId, type).length > 0;
  }

  async findOfOrder(orderId: string, flagId: string): Promise<OrderFlagState | null> {
    const flag = this.flags.find((candidate, index) => idAt(index) === flagId && candidate.orderId === orderId);
    return flag ? { id: flagId, type: flag.type, resolvedAt: this.resolutions.get(flagId)?.resolvedAt ?? null } : null;
  }

  async resolve(flagId: string, resolution: FlagResolution): Promise<boolean> {
    if (this.resolutions.has(flagId)) return false;
    this.resolutions.set(flagId, resolution);
    return true;
  }

  async resolveOpen(orderId: string, type: OrderFlagType, resolution: FlagResolution): Promise<void> {
    for (const id of this.openIds(orderId, type)) this.resolutions.set(id, resolution);
  }

  /** Đếm theo phường cần dữ liệu đơn: kiểm ở spec của adapter. */
  async countOpenByWard(): Promise<Map<string, number>> {
    return new Map();
  }

  private openIds(orderId: string, type: OrderFlagType): string[] {
    return this.flags.flatMap((flag, index) =>
      flag.orderId === orderId && flag.type === type && !this.resolutions.has(idAt(index)) ? [idAt(index)] : [],
    );
  }
}

const idAt = (index: number) => `flag-${index + 1}`;
