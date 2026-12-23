import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '#src/common/errors/business-errors.js';
import type { Paginated } from '#src/common/pagination/paginate.js';
import { TransactionRunner } from '#src/infrastructure/database/transaction-runner.port.js';
import { InventoryService } from '#src/modules/inventory/services/inventory.service.js';
import { VoucherService } from '#src/modules/voucher/services/voucher.service.js';
import { PaymentService } from '#src/modules/payment/services/payment.service.js';
import { BuyerOrderRepository } from '#src/modules/checkout/services/contracts/buyer-order.repository.js';
import type { BuyerOrderDetail, BuyerOrderQuery, BuyerOrderSummary } from '#src/modules/checkout/models/buyer-order.model.js';
import { OrderStatus, PaymentMethod } from '#src/modules/checkout/models/checkout.model.js';
import { findTransition } from '#src/modules/checkout/models/order-transitions.js';

const NOT_FOUND = 'Order not found';

/**
 * Khách hàng xem và huỷ đơn của chính mình (US-402, US-403). Đơn của Tài khoản khác, đơn lịch sử chưa gắn Tài khoản và
 * Mã đơn không có đều trả cùng một 404, để không lộ việc đơn tồn tại.
 */
@Injectable()
export class BuyerOrdersService {
  constructor(
    private readonly orders: BuyerOrderRepository,
    private readonly inventory: InventoryService,
    private readonly vouchers: VoucherService,
    private readonly payments: PaymentService,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  list(userId: string, query: BuyerOrderQuery): Promise<Paginated<BuyerOrderSummary>> {
    return this.orders.findPageByUser(userId, query);
  }

  async get(userId: string, orderNumber: string): Promise<BuyerOrderDetail> {
    const order = await this.orders.findByNumberForUser(orderNumber, userId);
    if (!order) throw new NotFoundError(NOT_FOUND);
    return order;
  }

  /**
   * Huỷ đơn COD (T7) trong một giao dịch: khoá đơn → kiểm bảng chuyển → đổi trạng thái có điều kiện → trả Hàng chờ xuất
   * về Tồn kho, trả lượt Voucher, huỷ Khoản thu COD, ghi lịch sử. Huỷ lặp hoặc đồng thời: request sau chờ khoá, thấy
   * `CANCELLED` và nhận 409, nên tồn, lượt Voucher và Khoản thu COD chỉ được đổi một lần.
   */
  async cancel(userId: string, orderNumber: string): Promise<BuyerOrderDetail> {
    await this.transactionRunner.run(async () => {
      const order = await this.orders.lockByNumberForUser(orderNumber, userId);
      if (!order) throw new NotFoundError(NOT_FOUND);
      const transition = findTransition({
        from: order.status,
        to: OrderStatus.CANCELLED,
        actor: 'BUYER',
        paymentMethod: order.paymentMethod,
      });
      if (!transition || !(await this.orders.updateStatusIf(order.id, transition.from, transition.to))) {
        throw new ConflictError(`Order cannot be cancelled in status ${order.status}`, { code: 'invalid_transition' });
      }
      await this.inventory.returnAwaitingDispatch(order.id);
      await this.vouchers.releaseUsage(order.id);
      if (order.paymentMethod === PaymentMethod.COD) await this.payments.cancelCodReceivable(order.id);
      await this.orders.addStatusChange({
        orderId: order.id,
        fromStatus: transition.from,
        toStatus: transition.to,
        transition: transition.id,
        actorType: 'BUYER',
        actorUserId: userId,
        reason: null,
      });
    });
    return this.get(userId, orderNumber);
  }
}
