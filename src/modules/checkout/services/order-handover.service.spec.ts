import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { AuditLog, type AuditEntry } from '#src/infrastructure/audit/audit-log.port.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import type { FulfillmentService, HandoverRequest } from '#src/modules/fulfillment/services/fulfillment.service.js';
import type { AdminOrdersService } from '#src/modules/checkout/services/admin-orders.service.js';
import { OrderHandoverService } from '#src/modules/checkout/services/order-handover.service.js';
import { AdminOrderRepository } from '#src/modules/checkout/services/contracts/admin-order.repository.js';
import type { AdminOrderDetail, AdminOrderRecord, AdminOrderSummary, OrderShipmentSource } from '#src/modules/checkout/models/admin-order.model.js';
import type { LockedOrder, NewOrderStatusChange } from '#src/modules/checkout/models/buyer-order.model.js';
import type { OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';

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
  findDeliveredBy(): Promise<string[]> {
    throw new Error('not used');
  }
}

class FakeAudit extends AuditLog {
  entries: AuditEntry[] = [];
  async record(entry: AuditEntry): Promise<void> {
    this.entries.push(entry);
  }
}

class InlineTransactionRunner extends TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

function setup() {
  const orders = new FakeOrders();
  const audit = new FakeAudit();
  const handovers: HandoverRequest[] = [];
  const fulfillment = {
    async requestHandover(request: HandoverRequest) {
      handovers.push(request);
    },
  };
  const reads = { get: async (id: string) => ({ id, status: orders.order?.status }) as AdminOrderDetail };
  const service = new OrderHandoverService(
    orders,
    fulfillment as unknown as FulfillmentService,
    audit,
    new InlineTransactionRunner(),
    reads as unknown as AdminOrdersService,
  );
  return { service, orders, audit, handovers };
}

describe('OrderHandoverService.handOver', () => {
  it('BR-SHP-07: hands a COD order over with the order total as COD and audits it, the order staying PACKING', async () => {
    const { service, handovers, audit } = setup();

    await expect(service.handOver('order-1', 'staff-1')).resolves.toMatchObject({ id: 'order-1', status: 'PACKING' });

    expect(handovers).toEqual([{ orderId: 'order-1', codAmount: 730_000n, actorUserId: 'staff-1' }]);
    expect(audit.entries).toEqual([
      expect.objectContaining({ actorUserId: 'staff-1', action: 'order.hand-over', entityId: 'order-1', after: { status: 'PACKING' } }),
    ]);
  });

  it('BR-SHP-07: an order paid online collects nothing on delivery', async () => {
    const { service, orders, handovers } = setup();
    orders.order = { ...SOURCE, paymentMethod: 'ONLINE' as PaymentMethod };

    await service.handOver('order-1', 'staff-1');

    expect(handovers[0]?.codAmount).toBe(0n);
  });

  it.each(['CONFIRMED', 'SHIPPING', 'CANCELLED'] as const)('T10: an order in %s cannot be handed over', async (status) => {
    const { service, orders, handovers } = setup();
    orders.order = { ...SOURCE, status };

    const error = await service.handOver('order-1', 'staff-1').catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ code: 'invalid_transition' });
    expect(handovers).toEqual([]);
  });

  it('US-604: an unknown order is not found', async () => {
    const { service } = setup();

    await expect(service.handOver('order-9', 'staff-1')).rejects.toBeInstanceOf(NotFoundError);
  });
});
