import { beforeEach, describe, expect, it } from 'vitest';
import { UnavailableError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { OutboxConsumers, type OutboxConsumer } from '#src/infrastructure/outbox/outbox-consumer.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import type { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { HandoverCompletionService } from '#src/modules/checkout/services/handover-completion.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import { OrderFlagRepository } from '#src/modules/checkout/services/contracts/order-flag.repository.js';
import type { AdminOrderRecord, AdminOrderSummary, OrderShipmentSource } from '#src/modules/checkout/models/admin-order.model.js';
import type { LockedOrder, NewOrderStatusChange } from '#src/modules/checkout/models/buyer-order.model.js';
import type { NewOrderFlag, OrderFlagType } from '#src/modules/checkout/models/order-flag.model.js';
import type { OrderStatus } from '#src/modules/checkout/models/checkout.model.js';

const SOURCE: OrderShipmentSource = {
  id: 'order-1',
  orderNumber: 'DH240001',
  status: 'PACKING',
  paymentMethod: 'COD',
  total: 730_000,
  contactName: 'Nguyễn Văn A',
  contactPhone: '0901234567',
  shippingProvinceCode: '79',
  shippingWardCode: '26740',
  shippingAddress: '12 Lê Lợi',
  totalWeightGrams: 1_200,
  items: [{ productName: 'Áo sơ mi', sku: 'SKU-1', quantity: 2, unitPrice: 350_000 }],
};

class FakeOrders extends AdminOrderRepository {
  order: OrderShipmentSource | null = { ...SOURCE };
  changes: NewOrderStatusChange[] = [];

  findPage(): Promise<Paginated<AdminOrderSummary>> {
    throw new Error('not used');
  }
  findById(): Promise<AdminOrderRecord | null> {
    throw new Error('not used');
  }
  countOtherReturnedToSender(): Promise<number> {
    throw new Error('not used');
  }
  async findShipmentSource(orderId: string): Promise<OrderShipmentSource | null> {
    return this.order?.id === orderId ? { ...this.order } : null;
  }
  async lockById(orderId: string): Promise<LockedOrder | null> {
    return this.order?.id === orderId ? { id: orderId, status: this.order.status, paymentMethod: this.order.paymentMethod } : null;
  }
  async updateStatusIf(orderId: string, from: OrderStatus, to: OrderStatus): Promise<boolean> {
    if (this.order?.id !== orderId || this.order.status !== from) return false;
    this.order.status = to;
    return true;
  }
  async addStatusChange(change: NewOrderStatusChange): Promise<void> {
    this.changes.push(change);
  }
}

class FakeFlags extends OrderFlagRepository {
  flags: NewOrderFlag[] = [];
  async add(flag: NewOrderFlag): Promise<void> {
    this.flags.push(flag);
  }
  async hasOpen(orderId: string, type: OrderFlagType): Promise<boolean> {
    return this.flags.some((flag) => flag.orderId === orderId && flag.type === type);
  }
  countOpenByWard(): Promise<Map<string, number>> {
    throw new Error('not used');
  }
}

class FakeConsumers extends OutboxConsumers {
  registered: OutboxConsumer[] = [];
  register(consumer: OutboxConsumer): void {
    this.registered.push(consumer);
  }
  forType(type: string): readonly OutboxConsumer[] {
    return this.registered.filter((consumer) => consumer.type === type);
  }
}

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

type Creation = Awaited<ReturnType<FulfillmentService['createShipment']>>;

function setup() {
  const orders = new FakeOrders();
  const flags = new FakeFlags();
  const consumers = new FakeConsumers();
  const calls: string[] = [];
  const fulfillment = {
    creation: { outcome: 'created', ghnOrderCode: 'GHN1' } as Creation | Error,
    failureRecorded: false,
    async createShipment(): Promise<Creation> {
      calls.push('ghn:create');
      if (this.creation instanceof Error) throw this.creation;
      return this.creation;
    },
    async recordCreationFailure() {
      const first = !this.failureRecorded;
      this.failureRecorded = true;
      return first;
    },
    async cancelShipment(orderId: string) {
      calls.push(`ghn:cancel:${orderId}`);
      return true;
    },
  };
  const inventory = { clearAwaitingDispatch: async (orderId: string) => void calls.push(`stock:clear:${orderId}`) };
  const consumer = new HandoverCompletionService(
    consumers,
    orders,
    flags,
    fulfillment as unknown as FulfillmentService,
    inventory as unknown as InventoryService,
    new InlineTransactionRunner(),
  );
  const handle = () =>
    consumer.handle({ id: 'event-1', type: consumer.type, aggregateType: 'order', aggregateId: 'order-1', payload: { orderId: 'order-1' } });
  return { consumer, consumers, handle, orders, flags, calls, fulfillment };
}

describe('HandoverCompletionService', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup();
  });

  it('registers itself for the hand-over event in the worker', () => {
    ctx.consumer.onModuleInit();

    expect(ctx.consumers.forType('fulfillment.handover-requested')).toEqual([ctx.consumer]);
  });

  it('T10, BR-INV-10: a created shipment moves the order to SHIPPING by the system and clears it from awaiting dispatch', async () => {
    await ctx.handle();

    expect(ctx.orders.order?.status).toBe('SHIPPING');
    expect(ctx.orders.changes).toEqual([
      {
        orderId: 'order-1',
        fromStatus: 'PACKING',
        toStatus: 'SHIPPING',
        transition: 'T10',
        actorType: 'SYSTEM',
        actorUserId: null,
        reason: null,
      },
    ]);
    expect(ctx.calls).toEqual(['ghn:create', 'stock:clear:order-1']);
  });

  it('T10: processing the event again does not ship the order twice', async () => {
    await ctx.handle();
    await ctx.handle();

    expect(ctx.orders.changes).toHaveLength(1);
  });

  it('BR-SHP-05: a GHN rejection keeps the order PACKING and raises one shipment_creation_failed flag with the error', async () => {
    ctx.fulfillment.creation = { outcome: 'failed', error: 'PHONE_INVALID: sai số' };

    await ctx.handle();
    await ctx.handle();

    expect(ctx.orders.order?.status).toBe('PACKING');
    expect(ctx.flags.flags).toEqual([{ orderId: 'order-1', type: 'SHIPMENT_CREATION_FAILED', details: { error: 'PHONE_INVALID: sai số' } }]);
  });

  it('US-1004: the flag of an order whose ward has no GHN mapping says so', async () => {
    ctx.fulfillment.creation = { outcome: 'failed', error: 'USER_ERR_COMMON: sai địa chỉ', wardUnmapped: true };

    await ctx.handle();

    expect(ctx.flags.flags).toEqual([
      {
        orderId: 'order-1',
        type: 'SHIPMENT_CREATION_FAILED',
        details: { error: 'USER_ERR_COMMON: sai địa chỉ', reason: 'ghn_ward_unmapped' },
      },
    ]);
  });

  it('BR-SHP-05: an unanswered GHN call fails the event for a retry without a flag', async () => {
    ctx.fulfillment.creation = new UnavailableError('GHN is unavailable');

    await expect(ctx.handle()).rejects.toBeInstanceOf(UnavailableError);
    expect(ctx.flags.flags).toEqual([]);
    expect(ctx.orders.order?.status).toBe('PACKING');
  });

  it('BR-SHP-05: a shipment no longer waiting for creation changes nothing', async () => {
    ctx.fulfillment.creation = { outcome: 'skipped' };

    await ctx.handle();

    expect(ctx.orders.changes).toEqual([]);
    expect(ctx.flags.flags).toEqual([]);
  });

  it('Mục 4.5: a shipment created for a cancelled order is cancelled at GHN and flagged once', async () => {
    ctx.orders.order = { ...SOURCE, status: 'CANCELLED' };

    await ctx.handle();
    await ctx.handle();

    expect(ctx.calls.filter((call) => call.startsWith('ghn:cancel'))).toEqual(['ghn:cancel:order-1', 'ghn:cancel:order-1']);
    expect(ctx.flags.flags).toEqual([{ orderId: 'order-1', type: 'SHIPMENT_EXCEPTION', details: { reason: 'created_for_cancelled_order' } }]);
    expect(ctx.orders.changes).toEqual([]);
  });
});
