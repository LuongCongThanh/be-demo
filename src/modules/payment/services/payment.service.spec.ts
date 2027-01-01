import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, InvalidInputError, NotFoundError } from '#src/common/errors/business-errors.js';
import { FakeClock } from '#src/infrastructure/clock/testing/fake-clock.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import type { PaymentGatewayClient } from '#src/modules/payment/services/contracts/payment-gateway.port.js';
import type { PaymentRepository } from '#src/modules/payment/services/contracts/payment.repository.js';
import type { NewPayment, Payment } from '#src/modules/payment/models/payment.model.js';
import { CodCollectionRepository } from '#src/modules/payment/services/contracts/cod-collection.repository.js';
import type { CodCollection, CodCollectionStatus } from '#src/modules/payment/models/cod-collection.model.js';

/** Bảng `cod_collections` trong bộ nhớ: đổi trạng thái chỉ khi dòng còn `PENDING`, như `UPDATE` có điều kiện. */
class FakeCodCollections extends CodCollectionRepository {
  rows = new Map<string, CodCollection>();

  async createPending(orderId: string, amount: bigint): Promise<CodCollection> {
    if (this.rows.has(orderId)) throw new Error('unique violation on order_id');
    const row: CodCollection = { id: `cod-${orderId}`, orderId, amount, status: 'PENDING', collectedAt: null };
    this.rows.set(orderId, row);
    return { ...row };
  }

  async changeFromPending(orderId: string, to: Exclude<CodCollectionStatus, 'PENDING'>, collectedAt: Date | null): Promise<boolean> {
    const row = this.rows.get(orderId);
    if (!row || row.status !== 'PENDING') return false;
    this.rows.set(orderId, { ...row, status: to, collectedAt });
    return true;
  }

  async lockByOrder(orderId: string): Promise<CodCollection | null> {
    return this.rows.get(orderId) ?? null;
  }

  async findStatus(orderId: string): Promise<CodCollectionStatus | null> {
    return this.rows.get(orderId)?.status ?? null;
  }
}

const placedAt = new Date('2026-11-29T10:00:00.000Z');
const order = { id: 'order-1', orderNumber: 'FS2611-7K3QZD', total: 230_000n, placedAt };

function payment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'payment-1',
    orderId: 'order-1',
    gateway: 'VNPAY',
    gatewayTxnRef: 'FS2611-7K3QZD-ABC234',
    amountRequested: 230_000n,
    status: 'PENDING',
    paymentUrl: null,
    paymentUrlExpiresAt: new Date('2026-11-29T10:10:00.000Z'),
    createdAt: new Date('2026-11-29T10:01:00.000Z'),
    ...overrides,
  };
}

describe('PaymentService', () => {
  const payments = {
    create: vi.fn((input: NewPayment) => Promise.resolve(payment({ ...input, createdAt: new Date() }))),
    findById: vi.fn(),
    findByTxnRef: vi.fn(),
    savePaymentUrl: vi.fn((id: string, paymentUrl: string) => Promise.resolve(payment({ id, paymentUrl }))),
    addNotification: vi.fn(),
    markNotificationProcessed: vi.fn(),
    lockFirstSucceeded: vi.fn(),
  };
  const gateways = { createPaymentLink: vi.fn(), verifyNotification: vi.fn(), queryPayment: vi.fn() };
  const codCollections = new FakeCodCollections();
  const clock = new FakeClock();
  const service = new PaymentService(payments as unknown as PaymentRepository, gateways as unknown as PaymentGatewayClient, codCollections, clock);

  beforeEach(() => {
    vi.clearAllMocks();
    codCollections.rows.clear();
    clock.set(new Date('2026-11-29T10:01:00.000Z'));
  });

  describe('startAttempt', () => {
    it('records a pending attempt for the order total whose link expires ten minutes after placement', async () => {
      const attempt = await service.startAttempt(order, 'MOMO');

      const created = payments.create.mock.calls[0][0];
      expect(created).toMatchObject({ orderId: 'order-1', gateway: 'MOMO', amountRequested: 230_000n });
      expect(created.paymentUrlExpiresAt.toISOString()).toBe('2026-11-29T10:10:00.000Z');
      expect(created.gatewayTxnRef).toMatch(/^FS2611-7K3QZD-[A-Z2-9]{6}$/);
      expect(attempt.status).toBe('PENDING');
      expect(gateways.createPaymentLink).not.toHaveBeenCalled();
    });

    it('gives every attempt its own gateway reference', async () => {
      await service.startAttempt(order, 'VNPAY');
      await service.startAttempt(order, 'VNPAY');

      const [first, second] = payments.create.mock.calls.map(([input]) => input.gatewayTxnRef);
      expect(first).not.toBe(second);
    });

    it('TC-CLOCK-007: a payment attempt is accepted at 6:59.999 and refused at 7:00 after placement', async () => {
      clock.set(new Date('2026-11-29T10:06:59.999Z'));
      await expect(service.startAttempt(order, 'VNPAY')).resolves.toMatchObject({ status: 'PENDING' });

      clock.advance(1);
      await expect(service.startAttempt(order, 'VNPAY')).rejects.toThrow(ConflictError);
      expect(payments.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('issueLink', () => {
    it('TC-CLOCK-008: a payment link is issued 1 ms before minute 10 and refused at minute 10', async () => {
      payments.findById.mockResolvedValue(payment());
      gateways.createPaymentLink.mockResolvedValue('https://sandbox.vnpayment.vn/pay?x=1');

      clock.set(new Date('2026-11-29T10:09:59.999Z'));
      await expect(service.issueLink('payment-1', order.orderNumber, '1.1.1.1')).resolves.toMatchObject({ paymentId: 'payment-1' });

      clock.advance(1);
      await expect(service.issueLink('payment-1', order.orderNumber, '1.1.1.1')).rejects.toThrow('Payment link has expired');
      expect(gateways.createPaymentLink).toHaveBeenCalledTimes(1);
    });

    it('asks the gateway for a link with the attempt creation time and shared expiry, then saves it', async () => {
      payments.findById.mockResolvedValue(payment());
      gateways.createPaymentLink.mockResolvedValue('https://sandbox.vnpayment.vn/pay?x=1');

      const link = await service.issueLink('payment-1', order.orderNumber, '203.0.113.9');

      expect(gateways.createPaymentLink).toHaveBeenCalledWith('VNPAY', {
        paymentId: 'payment-1',
        gatewayTxnRef: 'FS2611-7K3QZD-ABC234',
        orderNumber: 'FS2611-7K3QZD',
        amount: 230_000n,
        createdAt: new Date('2026-11-29T10:01:00.000Z'),
        expiresAt: new Date('2026-11-29T10:10:00.000Z'),
        clientIp: '203.0.113.9',
      });
      expect(payments.savePaymentUrl).toHaveBeenCalledWith('payment-1', 'https://sandbox.vnpayment.vn/pay?x=1');
      expect(link).toEqual({
        paymentId: 'payment-1',
        gateway: 'VNPAY',
        paymentUrl: 'https://sandbox.vnpayment.vn/pay?x=1',
        expiresAt: new Date('2026-11-29T10:10:00.000Z'),
      });
    });

    it('returns the saved link on retry instead of creating a second one', async () => {
      payments.findById.mockResolvedValue(payment({ paymentUrl: 'https://test-payment.momo.vn/pay/1' }));

      const link = await service.issueLink('payment-1', order.orderNumber, '203.0.113.9');

      expect(link.paymentUrl).toBe('https://test-payment.momo.vn/pay/1');
      expect(gateways.createPaymentLink).not.toHaveBeenCalled();
    });

    it('does not hand back a saved link once the attempt is settled or expired', async () => {
      const saved = { paymentUrl: 'https://test-payment.momo.vn/pay/1' };
      payments.findById.mockResolvedValueOnce(payment({ ...saved, status: 'SUCCEEDED' }));
      await expect(service.issueLink('payment-1', order.orderNumber, '1.1.1.1')).rejects.toThrow(ConflictError);

      clock.set(new Date('2026-11-29T10:10:00.000Z'));
      payments.findById.mockResolvedValueOnce(payment(saved));
      await expect(service.issueLink('payment-1', order.orderNumber, '1.1.1.1')).rejects.toThrow(ConflictError);
    });

    it('rejects an attempt that is missing, no longer pending, or past its link expiry', async () => {
      payments.findById.mockResolvedValueOnce(null);
      await expect(service.issueLink('missing', order.orderNumber, '1.1.1.1')).rejects.toThrow(NotFoundError);

      payments.findById.mockResolvedValueOnce(payment({ status: 'FAILED' }));
      await expect(service.issueLink('payment-1', order.orderNumber, '1.1.1.1')).rejects.toThrow(ConflictError);

      clock.set(new Date('2026-11-29T10:10:00.000Z'));
      payments.findById.mockResolvedValueOnce(payment());
      await expect(service.issueLink('payment-1', order.orderNumber, '1.1.1.1')).rejects.toThrow(ConflictError);
      expect(gateways.createPaymentLink).not.toHaveBeenCalled();
    });
  });

  describe('receiveNotification', () => {
    const result = { gatewayTxnRef: 'FS2611-7K3QZD-ABC234', dedupKey: 'k1', status: 'CAPTURED' as const };

    it('stores a verified notification once and returns its attempt', async () => {
      gateways.verifyNotification.mockReturnValue(result);
      payments.findByTxnRef.mockResolvedValue(payment());
      payments.addNotification.mockResolvedValue({ id: 'notification-1', processedAt: null });

      const received = await service.receiveNotification('VNPAY', { vnp_TxnRef: 'x' });

      expect(payments.addNotification).toHaveBeenCalledWith({
        gateway: 'VNPAY',
        dedupKey: 'k1',
        paymentId: 'payment-1',
        rawPayload: { vnp_TxnRef: 'x' },
      });
      expect(received).toEqual({ notificationId: 'notification-1', result, payment: payment(), duplicate: false });
    });

    it('flags a repeated notification as duplicate only once it was processed', async () => {
      gateways.verifyNotification.mockReturnValue(result);
      payments.findByTxnRef.mockResolvedValue(null);
      payments.addNotification.mockResolvedValueOnce({ id: 'notification-1', processedAt: new Date() });
      payments.addNotification.mockResolvedValueOnce({ id: 'notification-1', processedAt: null });

      await expect(service.receiveNotification('MOMO', {})).resolves.toMatchObject({ payment: null, duplicate: true });
      // Lần trước ghi inbox rồi lỗi trước khi áp dụng xong: lần gửi lại phải được xử lý tiếp.
      await expect(service.receiveNotification('MOMO', {})).resolves.toMatchObject({ duplicate: false });
      expect(payments.addNotification).toHaveBeenCalledWith(expect.objectContaining({ paymentId: null }));
    });

    it('marks a notification processed', async () => {
      await service.markNotificationProcessed('notification-1');

      expect(payments.markNotificationProcessed).toHaveBeenCalledWith('notification-1', new Date('2026-11-29T10:01:00.000Z'));
    });

    it('stores nothing when the signature check fails', async () => {
      gateways.verifyNotification.mockImplementation(() => {
        throw new InvalidInputError('VNPay notification signature is invalid');
      });

      await expect(service.receiveNotification('VNPAY', {})).rejects.toThrow(InvalidInputError);
      expect(payments.addNotification).not.toHaveBeenCalled();
    });
  });

  describe('lockOrderReceipt', () => {
    it('BR-REF-01: a COD order gives its collection once the money is collected, never before or after a cancel [TC-RTN-015]', async () => {
      await service.createCodReceivable({ id: 'order-cod', total: 230_000n });
      expect(await service.lockOrderReceipt('order-cod')).toBeNull();

      await service.markCodCollected('order-cod');
      expect(await service.lockOrderReceipt('order-cod')).toEqual({
        kind: 'COD_COLLECTION',
        id: 'cod-order-cod',
        orderId: 'order-cod',
        amountReceived: 230_000n,
      });

      await service.createCodReceivable({ id: 'order-cancelled', total: 1n });
      await service.cancelCodReceivable('order-cancelled');
      expect(await service.lockOrderReceipt('order-cancelled')).toBeNull();
      expect(payments.lockFirstSucceeded).not.toHaveBeenCalled();
    });

    it('BR-REF-01: an order without a COD collection gives its successful online payment [TC-RTN-015]', async () => {
      const receipt = { kind: 'PAYMENT', id: 'payment-1', orderId: 'order-1', amountReceived: 230_000n };
      payments.lockFirstSucceeded.mockResolvedValue(receipt);
      expect(await service.lockOrderReceipt('order-1')).toEqual(receipt);
    });
  });

  describe('COD receivable', () => {
    const codOrder = { id: 'order-cod', total: 330_000n };
    const statusOf = (orderId: string) => codCollections.rows.get(orderId)?.status;

    it('T2, BR-SHP-07: createCodReceivable writes one PENDING receivable whose amount is the order total', async () => {
      const created = await service.createCodReceivable(codOrder);

      expect(created).toMatchObject({ orderId: 'order-cod', amount: 330_000n, status: 'PENDING', collectedAt: null });
      expect([...codCollections.rows.values()]).toHaveLength(1);
    });

    it('T7, T9: cancelCodReceivable moves PENDING to CANCELLED once; a second call changes nothing and returns false', async () => {
      await service.createCodReceivable(codOrder);

      await expect(service.cancelCodReceivable('order-cod')).resolves.toBe(true);
      expect(statusOf('order-cod')).toBe('CANCELLED');
      await expect(service.cancelCodReceivable('order-cod')).resolves.toBe(false);
      expect(codCollections.rows.get('order-cod')).toMatchObject({ status: 'CANCELLED', collectedAt: null });
    });

    it('T7, T9: cancelling a COLLECTED receivable is a conflict and keeps it collected', async () => {
      await service.createCodReceivable(codOrder);
      await service.markCodCollected('order-cod');

      await expect(service.cancelCodReceivable('order-cod')).rejects.toThrow(ConflictError);
      expect(statusOf('order-cod')).toBe('COLLECTED');
    });

    it('T7, T9: cancelling a COD order without a receivable fails so the caller transaction rolls back', async () => {
      await expect(service.cancelCodReceivable('order-missing')).rejects.toThrow(/COD receivable missing/);
    });

    it('T11: markCodCollected moves PENDING to COLLECTED with collected_at from the clock; a repeat returns false', async () => {
      await service.createCodReceivable(codOrder);

      await expect(service.markCodCollected('order-cod')).resolves.toBe(true);
      expect(codCollections.rows.get('order-cod')).toMatchObject({ status: 'COLLECTED', collectedAt: new Date('2026-11-29T10:01:00.000Z') });

      clock.advance(60_000);
      await expect(service.markCodCollected('order-cod')).resolves.toBe(false);
      expect(codCollections.rows.get('order-cod')?.collectedAt).toEqual(new Date('2026-11-29T10:01:00.000Z'));
    });

    it('T11: collecting a CANCELLED receivable is a conflict; a missing one fails', async () => {
      await service.createCodReceivable(codOrder);
      await service.cancelCodReceivable('order-cod');

      await expect(service.markCodCollected('order-cod')).rejects.toThrow(ConflictError);
      expect(statusOf('order-cod')).toBe('CANCELLED');
      await expect(service.markCodCollected('order-missing')).rejects.toThrow(/COD receivable missing/);
    });
  });
});
