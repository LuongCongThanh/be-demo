import { beforeEach, describe, expect, it } from 'vitest';
import { NotFoundError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import type { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { RefundRequestsService } from '#src/modules/returns-refunds/services/refund-requests.service.js';
import { ReturnsRefundsService } from '#src/modules/returns-refunds/services/returns-refunds.service.js';
import {
  deliveredOrder,
  FakeReceipts,
  InMemoryOrderDirectory,
  InMemoryRefundRepository,
  InMemoryReturnRepository,
} from '#src/modules/returns-refunds/testing/in-memory-returns-refunds.js';

describe('ReturnsRefundsService', () => {
  let refunds: InMemoryRefundRepository;
  let receipts: FakeReceipts;
  let service: ReturnsRefundsService;
  const payment = { kind: 'PAYMENT', id: 'pay-1', orderId: 'order-1', amountReceived: 630_000n } as const;

  beforeEach(() => {
    refunds = new InMemoryRefundRepository();
    receipts = new FakeReceipts();
    const payments = receipts as unknown as PaymentService;
    service = new ReturnsRefundsService(
      new InMemoryReturnRepository(refunds),
      new InMemoryOrderDirectory([deliveredOrder()]),
      payments,
      new RefundRequestsService(refunds, payments),
      new InMemoryAuditLog().runner,
    );
  });

  it.each(['ORDER_CANCELLED', 'RETURNED_TO_SENDER'] as const)(
    'BR-REF-05, BR-REF-06: %s of a paid online order refunds the whole total once [TC-RTN-015]',
    async (reason) => {
      receipts.byOrder.set('order-1', payment);
      const first = await service.requestFullRefund('order-1', reason);
      expect(await service.requestFullRefund('order-1', reason)).toBe(first);
      expect(refunds.rows).toMatchObject([{ id: first, paymentId: 'pay-1', amount: 630_000n, reason, returnId: null }]);
    },
  );

  it('BR-REF-04: a COD order, or an online order without a payment, has nothing to refund when cancelled [TC-RTN-016]', async () => {
    expect(await service.requestFullRefund('order-1', 'ORDER_CANCELLED')).toBeNull();
    receipts.byOrder.set('order-1', { ...payment, kind: 'COD_COLLECTION' });
    expect(await service.requestFullRefund('order-1', 'ORDER_CANCELLED')).toBeNull();
    expect(refunds.rows).toEqual([]);
  });

  it.each(['AMOUNT_MISMATCH', 'UNEXPECTED_PAYMENT'] as const)(
    'BR-REF-05: %s refunds exactly what that payment received, once [TC-RTN-015]',
    async (reason) => {
      receipts.byPayment.set('pay-2', { ...payment, id: 'pay-2', amountReceived: 1_234n });
      const first = await service.requestPaymentRefund('pay-2', reason);
      expect(await service.requestPaymentRefund('pay-2', reason)).toBe(first);
      expect(refunds.rows).toMatchObject([{ paymentId: 'pay-2', amount: 1_234n, reason }]);
    },
  );

  it('BR-PAY-04: a payment that received nothing creates no refund [TC-RTN-015]', async () => {
    await expect(service.requestPaymentRefund('pay-9', 'AMOUNT_MISMATCH')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('BR-REF-06: two reasons on one payment cannot refund more than it received [TC-RTN-014]', async () => {
    receipts.byOrder.set('order-1', payment);
    await service.requestFullRefund('order-1', 'ORDER_CANCELLED');
    await expect(service.requestFullRefund('order-1', 'RETURNED_TO_SENDER')).rejects.toMatchObject({ code: 'refund_exceeds_received' });
    expect(refunds.rows).toHaveLength(1);
  });
});
