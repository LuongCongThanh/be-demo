import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import type { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { RefundsService } from '#src/modules/returns-refunds/services/refunds.service.js';
import {
  deliveredOrder,
  FakeReceipts,
  InMemoryOrderDirectory,
  InMemoryRefundRepository,
} from '#src/modules/returns-refunds/testing/in-memory-returns-refunds.js';

const NOW = new Date('2027-01-05T00:00:00.000Z');
const STAFF = 'staff-1';

describe('RefundsService', () => {
  let refunds: InMemoryRefundRepository;
  let audit: InMemoryAuditLog;
  let service: RefundsService;

  beforeEach(() => {
    refunds = new InMemoryRefundRepository();
    audit = new InMemoryAuditLog();
    const receipts = new FakeReceipts() as unknown as PaymentService;
    service = new RefundsService(refunds, new InMemoryOrderDirectory([deliveredOrder()]), receipts, audit, audit.runner, new FakeClock(NOW));
  });

  const owed = async (kind: 'PAYMENT' | 'COD_COLLECTION') =>
    (
      await refunds.create({
        source: { kind, id: 'source-1', orderId: 'order-1', amountReceived: 500n },
        reason: 'RETURN_ACCEPTED',
        returnId: 'return-1',
        amount: 500n,
      })
    ).id;

  it('BR-REF-01, BR-REF-03: an online refund is recorded with the gateway reference and audited; a repeat changes nothing [TC-RTN-012]', async () => {
    const id = await owed('PAYMENT');

    const recorded = await service.record(id, { gatewayRefundRef: 'VNP1', refundedAt: NOW }, STAFF);

    expect(recorded).toMatchObject({ status: 'REFUNDED', gatewayRefundRef: 'VNP1', gateway: 'VNPAY', orderNumber: 'FS2701-AAAAAA' });
    await expect(service.record(id, { gatewayRefundRef: 'VNP2', refundedAt: NOW }, STAFF)).rejects.toMatchObject({ code: 'refund_already_recorded' });
    expect(refunds.rows[0]).toMatchObject({ gatewayRefundRef: 'VNP1' });
    expect(audit.actions()).toEqual(['refund.record']);
  });

  it('BR-REF-04: a COD refund is recorded with the transfer reference and 4 digits, and has no gateway [TC-RTN-016]', async () => {
    const id = await owed('COD_COLLECTION');
    const recorded = await service.record(id, { bankTransferRef: 'FT1', receivingAccountLast4: '6789', refundedAt: NOW }, STAFF);
    expect(recorded).toMatchObject({ status: 'REFUNDED', bankTransferRef: 'FT1', receivingAccountLast4: '6789', gateway: null });
  });

  it.each([
    ['PAYMENT', {}],
    ['PAYMENT', { bankTransferRef: 'FT1', receivingAccountLast4: '6789' }],
    ['PAYMENT', { gatewayRefundRef: 'VNP1', receivingAccountLast4: '6789' }],
    ['COD_COLLECTION', {}],
    ['COD_COLLECTION', { bankTransferRef: 'FT1' }],
    ['COD_COLLECTION', { receivingAccountLast4: '6789' }],
    ['COD_COLLECTION', { gatewayRefundRef: 'VNP1' }],
    ['COD_COLLECTION', { gatewayRefundRef: 'VNP1', bankTransferRef: 'FT1', receivingAccountLast4: '6789' }],
  ] as const)('BR-REF-03, BR-REF-04: a %s refund refuses the references %j [TC-RTN-016]', async (kind, references) => {
    const id = await owed(kind);
    await expect(service.record(id, { ...references, refundedAt: NOW }, STAFF)).rejects.toBeInstanceOf(InvalidInputError);
    expect(refunds.rows[0]).toMatchObject({ status: 'REQUESTED' });
  });

  it('BR-REF-03: the refund date may be now but not later; an unknown refund is not found [TC-RTN-013]', async () => {
    const id = await owed('PAYMENT');
    const later = new Date(NOW.getTime() + 1);
    await expect(service.record(id, { gatewayRefundRef: 'VNP1', refundedAt: later }, STAFF)).rejects.toBeInstanceOf(InvalidInputError);
    await expect(service.record('unknown', { gatewayRefundRef: 'VNP1', refundedAt: NOW }, STAFF)).rejects.toBeInstanceOf(NotFoundError);
  });
});
