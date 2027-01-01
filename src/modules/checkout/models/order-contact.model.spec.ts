import { describe, expect, it } from 'vitest';
import { OrderStatus } from '#src/modules/checkout/models/checkout.model.js';
import { diffContact, isContactEditable } from '#src/modules/checkout/models/order-contact.model.js';

const CURRENT = { contactName: 'Nguyen Van A', contactPhone: '0901234567', shippingAddress: '1 Le Loi' };

describe('order contact (BR-ORD-10)', () => {
  it.each(Object.values(OrderStatus))('BR-ORD-10.1: an order in %s is editable only before it ships [TC-SOPS-012]', (status) => {
    expect(isContactEditable(status)).toBe(['PLACED', 'CONFIRMED', 'PACKING'].includes(status));
  });

  it('BR-ORD-10.3: the difference holds the old and new value of the changed fields only [TC-SOPS-016]', () => {
    expect(diffContact(CURRENT, { contactName: 'Nguyen Van A', contactPhone: '0907654321' })).toEqual({
      before: { contactPhone: '0901234567' },
      after: { contactPhone: '0907654321' },
    });
  });

  it('BR-ORD-10.3: sending the current values changes nothing [TC-SOPS-016]', () => {
    expect(diffContact(CURRENT, { ...CURRENT })).toBeNull();
    expect(diffContact(CURRENT, {})).toBeNull();
  });
});
