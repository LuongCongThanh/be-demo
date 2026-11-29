import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import {
  PaymentRepository,
  type NewPaymentNotification,
} from '#src/modules/payment/application/ports/payment.repository.js';
import type { NewPayment, Payment } from '#src/modules/payment/domain/payment.model.js';
import { asJson, PAYMENT_SELECT, toPayment } from '#src/modules/payment/infrastructure/payment-prisma.js';

@Injectable()
export class PrismaPaymentRepository extends PaymentRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async create(payment: NewPayment): Promise<Payment> {
    return toPayment(await this.txHost.tx.payment.create({ data: payment, select: PAYMENT_SELECT }));
  }

  async findById(id: string): Promise<Payment | null> {
    const row = await this.txHost.tx.payment.findUnique({ where: { id }, select: PAYMENT_SELECT });
    return row ? toPayment(row) : null;
  }

  async findByTxnRef(gatewayTxnRef: string): Promise<Payment | null> {
    const row = await this.txHost.tx.payment.findUnique({ where: { gatewayTxnRef }, select: PAYMENT_SELECT });
    return row ? toPayment(row) : null;
  }

  async savePaymentUrl(id: string, paymentUrl: string): Promise<Payment> {
    // Hai request retry cùng lúc: chỉ URL ghi trước được giữ, request sau đọc lại URL đó.
    await this.txHost.tx.payment.updateMany({ where: { id, paymentUrl: null }, data: { paymentUrl } });
    return toPayment(await this.txHost.tx.payment.findUniqueOrThrow({ where: { id }, select: PAYMENT_SELECT }));
  }

  async addNotification(notification: NewPaymentNotification): Promise<{ id: string; processedAt: Date | null }> {
    const { tx } = this.txHost;
    // skipDuplicates = ON CONFLICT DO NOTHING: trùng (gateway, dedup_key) không ném P2002, giao dịch còn dùng được.
    await tx.paymentNotification.createMany({
      data: [{ ...notification, rawPayload: asJson(notification.rawPayload) }],
      skipDuplicates: true,
    });
    return tx.paymentNotification.findUniqueOrThrow({
      where: { gateway_dedupKey: { gateway: notification.gateway, dedupKey: notification.dedupKey } },
      select: { id: true, processedAt: true },
    });
  }

  async markNotificationProcessed(id: string, processedAt: Date): Promise<void> {
    await this.txHost.tx.paymentNotification.update({ where: { id }, data: { processedAt } });
  }
}
