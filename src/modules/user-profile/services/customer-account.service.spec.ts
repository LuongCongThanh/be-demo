import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import { customerTestWorld } from '#src/modules/user-profile/testing/customer-test-fakes.js';

describe('CustomerAccountService', () => {
  it('TC-CUST-103 (AC02): a phone search records the access, an email search or no search does not', async () => {
    const w = customerTestWorld();
    w.customers.add();

    await w.service.findAllCustomers({ q: '091 234-5678' }, 1, 20, 'admin-1');
    await w.service.findAllCustomers({ q: 'khach@x.local' }, 1, 20, 'admin-1');
    await w.service.findAllCustomers({}, 1, 20, 'admin-1');

    expect(w.accessLog.phoneSearches).toEqual([{ actorUserId: 'admin-1', phone: '0912345678' }]);
    expect(w.customers.filters.map((f) => f.term?.kind ?? null)).toEqual(['phone', 'email', null]);
  });

  it('TC-CUST-105 (AC03): an id that is not a Customer is 404 and records nothing', async () => {
    const w = customerTestWorld();

    await expect(w.service.findOneCustomer('staff-1', 'admin-1')).rejects.toBeInstanceOf(NotFoundError);

    expect(w.accessLog.detailViews).toEqual([]);
  });

  it('TC-CUST-105 (AC03): the detail adds sign-in methods and the last disablement, and records the view', async () => {
    const w = customerTestWorld();
    const customer = w.customers.add();
    w.auth.methods.set(customer.id, { hasPassword: false, googleLinked: true });
    const lastDisablement = { reason: 'bom hang', disabledAt: new Date(1000), disabledBy: { id: 'admin-1', email: 'a@x.local' } };
    w.auth.disablements.set(customer.id, lastDisablement);

    const detail = await w.service.findOneCustomer(customer.id, 'admin-1');

    expect(detail).toEqual({ ...customer, hasPassword: false, googleLinked: true, lastDisablement });
    expect(w.accessLog.detailViews).toEqual([{ actorUserId: 'admin-1', customerId: customer.id }]);
  });

  it('CMP-07: a failing access log write fails the detail and the phone search, so no data leaves unlogged (AC06)', async () => {
    const w = customerTestWorld();
    const customer = w.customers.add();
    w.accessLog.failWith = new Error('db down');

    await expect(w.service.findOneCustomer(customer.id, 'admin-1')).rejects.toThrow('db down');
    await expect(w.service.findAllCustomers({ q: '0912345678' }, 1, 20, 'admin-1')).rejects.toThrow('db down');
  });

  it('TC-CUST-106 (AC04): disabling locks the row, writes the disablement and the audit with the reason, then commits', async () => {
    const w = customerTestWorld();
    const customer = w.customers.add({ status: 'ACTIVE' });

    const detail = await w.service.disableCustomer(customer.id, 'bom hang', 'admin-1');

    expect(detail.status).toBe('DISABLED');
    expect(w.customers.lockedIds).toEqual([customer.id]);
    expect(w.auth.disabled).toEqual([{ accountId: customer.id, actorId: 'admin-1', reason: 'bom hang' }]);
    expect(w.audit.entries).toEqual([
      {
        actorUserId: 'admin-1',
        action: 'customer.disable',
        entityType: 'user',
        entityId: customer.id,
        before: { status: 'ACTIVE' },
        after: { status: 'DISABLED' },
        reason: 'bom hang',
      },
    ]);
    expect(w.events).toEqual(['audit', 'commit']);
    expect(w.accessLog.detailViews).toEqual([]);
  });

  it('TC-CUST-106 (AC04): a missing id is 404 and a non-Customer id changes nothing', async () => {
    const w = customerTestWorld();

    await expect(w.service.disableCustomer('staff-1', 'x', 'admin-1')).rejects.toBeInstanceOf(NotFoundError);
    await expect(w.service.enableCustomer('staff-1', 'admin-1')).rejects.toBeInstanceOf(NotFoundError);

    expect(w.auth.disabled).toEqual([]);
    expect(w.audit.entries).toEqual([]);
  });

  it('TC-CUST-107 (AC05): enabling returns the status chosen by auth and writes the audit customer.enable', async () => {
    const w = customerTestWorld();
    const customer = w.customers.add({ status: 'DISABLED' });
    w.auth.methods.set(customer.id, { hasPassword: false, googleLinked: false });

    const detail = await w.service.enableCustomer(customer.id, 'admin-1');

    expect(detail.status).toBe('PENDING');
    expect(w.audit.entries).toEqual([
      {
        actorUserId: 'admin-1',
        action: 'customer.enable',
        entityType: 'user',
        entityId: customer.id,
        before: { status: 'DISABLED' },
        after: { status: 'PENDING' },
      },
    ]);
    expect(w.accessLog.detailViews).toEqual([]);
  });

  it('TC-CUST-108 (AC06): a wrong source state is a 409 with no disablement and no audit', async () => {
    const w = customerTestWorld();
    const disabled = w.customers.add({ status: 'DISABLED' });
    const active = w.customers.add({ status: 'ACTIVE' });

    await expect(w.service.disableCustomer(disabled.id, 'x', 'admin-1')).rejects.toBeInstanceOf(ConflictError);
    await expect(w.service.enableCustomer(active.id, 'admin-1')).rejects.toBeInstanceOf(ConflictError);

    expect(w.auth.disabled).toEqual([]);
    expect(w.audit.entries).toEqual([]);
  });
});
