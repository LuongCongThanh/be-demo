import { describe, expect, it } from 'vitest';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import type { FulfillmentService } from '#src/modules/fulfillment/services/fulfillment.service.js';
import type { AdminOrdersService } from '#src/modules/checkout/services/admin-orders.service.js';
import { OrderContactRepository } from '#src/modules/checkout/services/contracts/order-contact.repository.js';
import { OrderContactService } from '#src/modules/checkout/services/order-contact.service.js';
import type { LockedOrderContact, OrderContactPatch } from '#src/modules/checkout/models/order-contact.model.js';

class FakeContacts extends OrderContactRepository {
  rows = new Map<string, LockedOrderContact>();
  updates: OrderContactPatch[] = [];
  async lock(orderId: string): Promise<LockedOrderContact | null> {
    return this.rows.get(orderId) ?? null;
  }
  async update(orderId: string, changes: OrderContactPatch): Promise<void> {
    this.updates.push(changes);
    this.rows.set(orderId, { ...this.rows.get(orderId)!, ...changes });
  }
}

function setup(status: LockedOrderContact['status'] = 'PLACED', shipmentInProgress = false) {
  const contacts = new FakeContacts();
  contacts.rows.set('o1', { status, contactName: 'A', contactPhone: '0901234567', shippingAddress: '1 Le Loi' });
  const audit = new InMemoryAuditLog();
  const fulfillment = { hasShipmentInProgress: async () => shipmentInProgress } as unknown as FulfillmentService;
  const reads = { get: async (id: string) => ({ id }) } as unknown as AdminOrdersService;
  return { contacts, audit, service: new OrderContactService(contacts, fulfillment, audit, audit.runner, reads) };
}

describe('OrderContactService', () => {
  it('US-610 AC5, BR-ORD-10.3: writes the changed fields and one audit row with their old and new values [TC-SOPS-016]', async () => {
    const { contacts, audit, service } = setup('PACKING');

    await service.update('o1', { contactName: 'A', contactPhone: '0907654321' }, 'staff-1');

    expect(contacts.updates).toEqual([{ contactPhone: '0907654321' }]);
    expect(audit.entries).toEqual([
      {
        actorUserId: 'staff-1',
        action: 'order.contact-update',
        entityType: 'order',
        entityId: 'o1',
        before: { contactPhone: '0901234567' },
        after: { contactPhone: '0907654321' },
      },
    ]);
  });

  it('BR-ORD-10.3: sending the current value writes nothing [TC-SOPS-016]', async () => {
    const { contacts, audit, service } = setup();
    await service.update('o1', { contactName: 'A' }, 'staff-1');
    expect([contacts.updates, audit.entries]).toEqual([[], []]);
  });

  it.each([
    ['SHIPPING', true, 'contact_not_editable'],
    ['CANCELLED', false, 'contact_not_editable'],
    ['PENDING_PAYMENT', false, 'contact_not_editable'],
    ['PACKING', true, 'shipment_in_progress'],
  ] as const)(
    'BR-ORD-10.1: an order in %s (shipment in progress: %s) is 409 %s and keeps its contact [TC-SOPS-014]',
    async (status, inProgress, code) => {
      const { contacts, audit, service } = setup(status, inProgress);

      const error = await service.update('o1', { contactName: 'B' }, 'staff-1').catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(ConflictError);
      expect(error).toMatchObject({ code });
      expect([contacts.updates, audit.entries]).toEqual([[], []]);
    },
  );

  it('US-610: an unknown order is 404 and an empty change is 400 [TC-SOPS-013]', async () => {
    const { service } = setup();
    await expect(service.update('missing', { contactName: 'B' }, 'staff-1')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.update('o1', { contactName: undefined }, 'staff-1')).rejects.toBeInstanceOf(InvalidInputError);
  });
});
